import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ArtClient, ArtFailureCode, ArtJob, ArtResult, ClaimedArt, PackedArtResult } from './art-client'
import { ArtRefusedError, LeaseLostError, ResultUnansweredError } from './art-client'
import type { Exporter, ExportRun, StartedRender } from './art-export'
import type { JobFiles } from './art-files'
import {
  isSetIndexPath,
  isStorePath,
  jobFiles,
  listStore,
  ownPathsIn,
  readIndexMerges,
  readIndexOrigin,
  readIndexSets,
  readStoreMaps,
  removeJobFiles,
  uploadRounds,
  writeHave,
  writeStoreFile,
} from './art-files'
import { writeArtPack } from './art-pack'
import { FileCache } from './file-cache'
import { inParallel } from './in-parallel'
import { isRecord, isStringArray } from './json'
import type { ProcessPool } from './process-pool'

// beside the parse loop: claims an art job, has the export plan and draw only what the art bucket lacks, sends the
// new files other matches can share through the api, then the match's own files and manifest in one pack. a warm job
// draws a patch's base looks and maps instead of a match, and a predraw job a patch's pre-drawn sets and their index. a
// match job of a patch with an index is drawn from its sets

// half the 1.2 a skin is drawn at, for effects and for the class art that isn't a body or weapon: it's soft or moves
// fast, and takes half the bytes this way
const EFFECT_PIXELS_PER_UNIT = '0.6'

// about as long as a part of the predraw takes, so a backlog of matches slows a predraw down but can't hold it up
const JOBS_BETWEEN_PARTS = 20

export type ArtRunnerDeps = {
  art: ArtClient
  pool: Pick<ProcessPool, 'report'>
  exporter: Exporter
  // the game folder of a patch is <gameRoot>/<patch>, as for the parse processes
  gameRoot: string
  workDir: string
  artFormat: number
  // the format of the pre-drawn sets the export draws, null when it draws none: the api then hands out no predraw job
  // and no set index
  setFormat: number | null
  renewEveryMs: number
  exportTimeoutMs: number
  warmTimeoutMs: number
  // how long naming a patch's sets may take, and how long drawing them may, all parts together
  predrawTimeoutMs: number
  // how many draws a patch's sets are split over; matches that wait for their art are drawn between them
  predrawParts: number
  // whether predraw checks each set against the look baked in (`predraw draw --check`)
  isPredrawChecked: boolean
  // the waits between tries of a file another attempt is uploading
  uploadRetryDelaysMs: number[]
  // how many art files are read or sent at once
  transfersAtOnce: number
  // how much of the art files it read the runner keeps in memory
  cacheBytes: number
}

// one claimed job as it runs; leaseLost aborts once a renewal hears the lease is gone
type Attempt = { job: ClaimedArt; files: JobFiles; leaseLost: AbortSignal }

type Failure = { kind: 'failure'; code: ArtFailureCode; message: string }
// waiting: the sets a match is drawn from aren't all in the art bucket yet
type Outcome =
  | { kind: 'result'; result: ArtResult }
  | { kind: 'packed-result'; result: PackedArtResult }
  | { kind: 'waiting'; missingSets: string[] }
  | Failure
type StepOutput = { kind: 'done'; stdout: string } | Failure

// what the runner reads of the export's plan (ExportPlan in the export's scripts/export-plan.ts); with --sets, the
// sets its manifest will name, which the art bucket must hold before the manifest is sent
type ExportPlan = {
  patch: string
  mapId: number
  groupPaths: string[]
  mapPath: string
  sets: string[]
}

type PlanOutput = { kind: 'planned'; plan: ExportPlan } | Failure

// null when the export printed something other than a plan
function readExportPlan(stdout: string): ExportPlan | null {
  const plan: unknown = JSON.parse(stdout)

  if (!isRecord(plan) || !isRecord(plan.map) || !Array.isArray(plan.groups)) {
    return null
  }

  const groups: unknown[] = plan.groups
  const groupPaths = groups.map((group) => (isRecord(group) ? group.path : undefined))
  const sets = plan.sets ?? []
  const { patch, mapId } = plan
  const mapPath = plan.map.path

  if (typeof patch !== 'string' || typeof mapId !== 'number' || typeof mapPath !== 'string') {
    return null
  }

  if (!isStringArray(groupPaths) || !isStringArray(sets)) {
    return null
  }

  return { patch, mapId, groupPaths, mapPath, sets }
}

export class ArtRunner {
  // the runner outlives its jobs, so the next match finds what this one read
  private readonly cache: FileCache

  constructor(private readonly deps: ArtRunnerDeps) {
    this.cache = new FileCache(deps.cacheBytes)
  }

  // claims one art job, exports its art and answers
  async runOnce(): Promise<'idle' | 'done'> {
    const report = { ...this.deps.pool.report(), artFormat: this.deps.artFormat, setFormat: this.deps.setFormat }
    const job = await this.deps.art.claim(report)

    if (!job) {
      return 'idle'
    }

    const artDir = join(this.deps.workDir, 'art')
    const leaseLost = new AbortController()
    const renewal = setInterval(() => void this.renew(job, leaseLost), this.deps.renewEveryMs)

    try {
      await this.attempt({ job, files: jobFiles(artDir, job.jobId), leaseLost: leaseLost.signal })
    } finally {
      clearInterval(renewal)
      removeJobFiles(artDir, job.jobId)
    }

    return 'done'
  }

  private async renew(job: ArtJob, leaseLost: AbortController): Promise<void> {
    try {
      if (!(await this.deps.art.renew(job))) {
        leaseLost.abort()
      }
    } catch (error) {
      console.error(`renew art job ${job.jobId}:`, error)
    }
  }

  private async attempt(attempt: Attempt): Promise<void> {
    const { job } = attempt

    try {
      const outcome = await this.exportArt(attempt)

      throwIfLeaseLost(attempt)

      if (outcome.kind === 'result') {
        await this.deps.art.result(job, outcome.result)
      } else if (outcome.kind === 'packed-result') {
        await this.deps.art.packedResult(job, outcome.result)
      } else if (outcome.kind === 'waiting') {
        await this.waitForSets(job, outcome.missingSets)
      } else {
        await this.deps.art.failure(job, outcome.code, outcome.message)
      }
    } catch (error) {
      console.error(`art job ${job.jobId}:`, error)

      // another attempt owns the job now, or the result may have been taken: either way nothing more is sent
      if (error instanceof LeaseLostError || error instanceof ResultUnansweredError) {
        return
      }

      const code = error instanceof ArtRefusedError ? 'export-failed' : 'worker-error'

      await this.deps.art.failure(job, code, String(error).slice(0, 500))
    }
  }

  private async exportArt(attempt: Attempt): Promise<Outcome> {
    const { job, files } = attempt
    const gameFolder = join(this.deps.gameRoot, job.patch)

    // the patch names a folder, so it must look like one (11.00)
    if (!/^\d+(\.\d+)*$/.test(job.patch) || !existsSync(gameFolder)) {
      return failure('export-failed', `the worker has no game folder for patch ${job.patch}`)
    }

    mkdirSync(files.store, { recursive: true })

    if (job.kind === 'warm') {
      return this.exportWarm(attempt, gameFolder)
    }

    if (job.kind === 'predraw') {
      return this.exportPredraw(attempt, gameFolder)
    }

    return this.exportMatch(attempt, gameFolder)
  }

  // with the patch's set index, the plan and render name the players' sets instead of drawing their art, and the
  // manifest is in the sets' format. the render reads the sets' files, not their sheets, to cut each down to what the
  // match draws. an index the export can't draw from is left out, and the match is drawn as without one
  private async exportMatch(attempt: Attempt, gameFolder: string): Promise<Outcome> {
    const { job, files } = attempt

    writeFileSync(files.line, job.line ?? new Uint8Array())

    const isFromSets = await this.canDrawFromSets(attempt, gameFolder)
    const setsArgs = isFromSets ? ['--sets', files.index] : []
    const outputArgs = ['--have', files.have, '--manifest', files.manifest]
    const args = ['render', gameFolder, files.line, files.store, ...outputArgs, ...setsArgs]
    const options = { timeoutMs: this.deps.exportTimeoutMs, signal: attempt.leaseLost }
    const started = this.deps.exporter.startRender(args, options)

    try {
      return await this.drawMatch(attempt, started, isFromSets)
    } finally {
      // it still waits for its go-ahead when the match isn't drawn after all
      await started.stop()
    }
  }

  private async drawMatch(attempt: Attempt, started: StartedRender, isFromSets: boolean): Promise<Outcome> {
    const { job, files } = attempt
    const planned = await this.planOf(attempt, started)

    if (planned.kind === 'failure') {
      return planned
    }

    const { plan } = planned
    const planPaths = plannedPaths(plan)
    const setPaths = plan.sets

    // the api refuses a manifest naming a file it lacks, and drawing the players here would be thrown away once the
    // sets are there; a match without an index has none to wait for
    const missingSets = await this.deps.art.missing(job, setPaths)

    if (missingSets.length > 0) {
      return { kind: 'waiting', missingSets }
    }

    const present = await this.presentOf(job, planPaths)
    const downloaded = [...present, ...setPaths]

    // the render reads the art groups and map file it doesn't draw again, to name their sheets, and the sets; it
    // needs no sheets
    await this.download(job, downloaded, files.store)
    writeHave(files, present)

    const rendered = await this.timed(attempt, 'render', () => started.render())

    if (rendered.kind === 'failure') {
      return rendered
    }

    const ownPaths = ownPathsIn(writtenBeside(files.store, downloaded), planPaths)

    await this.upload(attempt, [...downloaded, ...ownPaths])

    const ownFiles = ownPaths.map((path) => ({ path, bytes: readFileSync(join(files.store, path)) }))
    const pack = writeArtPack(readFileSync(files.manifest), ownFiles)
    const maps = [{ patch: plan.patch, mapId: plan.mapId, path: plan.mapPath }]

    return { kind: 'packed-result', result: { pack, maps, artFormat: this.artFormatOf(isFromSets) } }
  }

  // downloads the patch's set index, if the claim named one, and says whether the export can draw the match from it
  private async canDrawFromSets(attempt: Attempt, gameFolder: string): Promise<boolean> {
    const { job, files } = attempt

    if (!job.setIndex) {
      return false
    }

    writeFileSync(files.index, await this.readFile(job, job.setIndex))

    const refusal = this.setsRefusal(files.index, gameFolder)

    if (refusal === null) {
      return true
    }

    console.warn(`art job ${job.jobId}: draws the match without ${job.setIndex}: ${refusal}`)

    return false
  }

  // render --sets and plan --sets exit 1 for an index of another set format or one named from another game file, and
  // that would fail the match for good. the match is drawn per look then, as for a patch with no index
  private setsRefusal(indexFile: string, gameFolder: string): string | null {
    const origin = readIndexOrigin(indexFile)

    if (!origin) {
      return 'it is not a set index'
    }

    if (origin.format !== this.deps.setFormat) {
      const format = String(origin.format).slice(0, 20)

      return `its sets are format ${format}, the export draws ${this.deps.setFormat ?? 'none'}`
    }

    const gameFile = join(gameFolder, 'BrawlhallaAir.swf')

    if (!existsSync(gameFile)) {
      return `${gameFolder} has no BrawlhallaAir.swf`
    }

    if (origin.game !== fileDigest(gameFile)) {
      return `it was named from another BrawlhallaAir.swf than ${gameFolder}'s`
    }

    return null
  }

  // a match drawn from sets is in the sets' format, so raising the reported format to it later finds the match done
  private artFormatOf(isFromSets: boolean): number {
    if (isFromSets && this.deps.setFormat !== null) {
      return this.deps.setFormat
    }

    return this.deps.artFormat
  }

  private async waitForSets(job: ArtJob, missingSets: string[]): Promise<void> {
    console.log(`art job ${job.jobId}: waits for ${missingSets.length} sets, such as ${missingSets[0]}`)

    await this.deps.art.wait(job)
  }

  // names the patch's sets and effects, draws those the art bucket lacks and sends them, merges the class sets into the
  // index's merged groups and sends those, then the index once every file it names is stored. a match's manifest names
  // a merged group in place of its class sets, so a patch with one missing gets no index. a draw that failed some sets
  // or ran out of time still sends the sets it finished, so running the job again draws only the rest
  private async exportPredraw(attempt: Attempt, gameFolder: string): Promise<Outcome> {
    const { job, files } = attempt
    const effectSize = ['--effect-pixels-per-unit', EFFECT_PIXELS_PER_UNIT]
    const nameArgs = ['predraw', 'name', gameFolder, '--patch', job.patch, '--index', files.index, ...effectSize]
    const named = await this.step(attempt, nameArgs, this.deps.predrawTimeoutMs)

    if (named.kind === 'failure') {
      return named
    }

    const indexPath = named.stdout.trim()

    if (!isSetIndexPath(indexPath)) {
      return failure('export-failed', `predraw name printed ${indexPath.slice(0, 100)}, not a set index path`)
    }

    const setPaths = readIndexSets(files.index)
    const merges = readIndexMerges(files.index)

    if (!setPaths || !merges) {
      return failure('export-failed', `predraw name wrote ${indexPath}, which is not a set index`)
    }

    const drawn = await this.drawSets(attempt, gameFolder, setPaths)

    if (drawn.kind === 'failure') {
      return drawn
    }

    const merged = await this.mergeClassSets(attempt, setPaths, merges)

    if (merged.kind === 'failure') {
      return merged
    }

    const namedPaths = [...setPaths, ...merges.keys()]
    const unstored = await this.deps.art.missing(job, namedPaths)

    if (unstored.length > 0) {
      return failure(
        'export-failed',
        `the art bucket lacks ${unstored.length} files ${indexPath} names: ${unstored[0]}`,
      )
    }

    writeStoreFile(files.store, indexPath, readFileSync(files.index))
    await this.sendFile(attempt, indexPath)

    const result = { manifest: null, maps: [], artFormat: this.deps.artFormat, setIndex: indexPath }

    return { kind: 'result', result }
  }

  // a draw of one shard leaves the merged groups to predraw merge, which can be handed the class sets an earlier run
  // sent. a part's sets are sent even when it failed, and the parts after it are drawn all the same, so running the job
  // again has only the failed ones left
  private async drawSets(attempt: Attempt, gameFolder: string, setPaths: string[]): Promise<StepOutput> {
    const { job, files } = attempt

    writeHave(files, await this.presentOf(job, setPaths))

    const checkArgs = this.deps.isPredrawChecked ? ['--check'] : []
    const drawArgs = ['predraw', 'draw', gameFolder, files.store, '--index', files.index, '--have', files.have]
    const parts = this.deps.predrawParts
    const partTimeoutMs = Math.ceil(this.deps.predrawTimeoutMs / parts)
    let firstFailure: Failure | null = null

    for (let part = 1; part <= parts; part++) {
      const partArgs = [...drawArgs, '--shard', `${part}/${parts}`, ...checkArgs]
      const drawn = await this.step(attempt, partArgs, partTimeoutMs)

      // asks about the whole store each time: a killed worker leaves files there it never sent
      await this.upload(attempt, [])

      if (drawn.kind === 'failure') {
        console.error(`art job ${job.jobId}: part ${part} of ${parts}: ${drawn.message}`)
        firstFailure ??= drawn
      }

      await this.runWaitingJobs(attempt)
    }

    return firstFailure ?? { kind: 'done', stdout: '' }
  }

  // the predraw's own lease keeps it from being claimed again here. a failed claim is only logged: the predraw doesn't
  // depend on it
  private async runWaitingJobs(attempt: Attempt): Promise<void> {
    try {
      for (let ran = 0; ran < JOBS_BETWEEN_PARTS && !attempt.leaseLost.aborted; ran++) {
        if ((await this.runOnce()) === 'idle') {
          return
        }
      }
    } catch (error) {
      console.error(`art jobs waiting for predraw ${attempt.job.jobId}:`, error)
    }
  }

  // predraw merge writes a merged group from its class sets' files in the store, so those of a group still to write
  // that an earlier run sent come down first. it exits 3 when it can't write one, or when a set or an effect is in
  // neither the store nor --have, and the predraw fails then
  private async mergeClassSets(
    attempt: Attempt,
    setPaths: string[],
    merges: Map<string, string[]>,
  ): Promise<StepOutput> {
    const { job, files } = attempt
    const present = await this.presentOf(job, [...setPaths, ...merges.keys()])
    const presentPaths = new Set(present)
    const toWrite = [...merges].filter(([group]) => !presentPaths.has(group))
    const members = new Set(toWrite.flatMap(([, classSets]) => classSets))
    const sent = [...members].filter((path) => presentPaths.has(path) && !existsSync(join(files.store, path)))

    await this.download(job, sent, files.store)
    writeHave(files, present)

    const mergeArgs = ['predraw', 'merge', files.store, '--index', files.index, '--have', files.have]
    const merged = await this.step(attempt, mergeArgs, this.deps.predrawTimeoutMs)

    await this.upload(attempt, sent)

    return merged
  }

  private async exportWarm(attempt: Attempt, gameFolder: string): Promise<Outcome> {
    const { job, files } = attempt
    const warmArgs = ['warm', gameFolder, files.store, '--patch', job.patch]
    const listed = await this.step(attempt, [...warmArgs, '--list'])

    if (listed.kind === 'failure') {
      return listed
    }

    const listedPaths = listed.stdout.split('\n').filter(Boolean)
    const strayPath = listedPaths.find((path) => !isStorePath(path))

    if (strayPath !== undefined) {
      return failure('export-failed', `warm --list names ${strayPath}, not a store path`)
    }

    const present = await this.presentOf(job, listedPaths)

    // the result names every map file of the patch, so those already stored come down to tell their map ids
    const storedMaps = present.filter((path) => path.startsWith('maps/'))

    await this.download(job, storedMaps, files.store)
    writeHave(files, present)

    const warmHaveArgs = [...warmArgs, '--have', files.have]
    const warmed = await this.step(attempt, warmHaveArgs, this.deps.warmTimeoutMs)

    if (warmed.kind === 'failure') {
      return warmed
    }

    await this.upload(attempt, present)

    const maps = readStoreMaps(files.store)

    return { kind: 'result', result: { manifest: null, maps, artFormat: this.deps.artFormat } }
  }

  // the paths the art bucket already holds
  private async presentOf(job: ArtJob, paths: string[]): Promise<string[]> {
    const missing = new Set(await this.deps.art.missing(job, paths))

    return paths.filter((path) => !missing.has(path))
  }

  private async download(job: ArtJob, paths: string[], store: string): Promise<void> {
    await inParallel(paths, this.deps.transfersAtOnce, async (path) => {
      writeStoreFile(store, path, await this.readFile(job, path))
    })
  }

  private readFile(job: ArtJob, path: string): Promise<Uint8Array> {
    return this.cache.read(path, () => this.deps.art.readFile(job, path))
  }

  // sends what the export wrote that the bucket still lacks: a sheet shared with another match may be there already.
  // only a path the export wrote is read, whatever the api answers. several go at once, but a file only after every
  // file it may name is stored. leftOut: what came down from the bucket, or goes up in the match's pack
  private async upload(attempt: Attempt, leftOut: string[]): Promise<void> {
    const { job, files } = attempt
    const written = writtenBeside(files.store, leftOut)
    const writtenPaths = new Set(written)
    const missing = await this.deps.art.missing(job, written)

    const toSend = missing.filter((path) => writtenPaths.has(path))

    for (const paths of uploadRounds(toSend)) {
      await inParallel(paths, this.deps.transfersAtOnce, (path) => this.sendFile(attempt, path))
    }
  }

  // another attempt may be uploading the same path, a sheet two matches share. the file is sent again a few times rather
  // than dropping the job's whole export; if it still isn't stored after that the job fails as worker-error, to run
  // again, and no manifest goes out before it
  private async sendFile(attempt: Attempt, path: string): Promise<void> {
    const bytes = readFileSync(join(attempt.files.store, path))
    const delaysMs = this.deps.uploadRetryDelaysMs

    for (let tries = 1; ; tries++) {
      throwIfLeaseLost(attempt)

      if ((await this.deps.art.putFile(attempt.job, path, bytes)) === 'stored') {
        this.cache.forget(path)

        return
      }

      const delayMs = delaysMs[tries - 1]

      if (delayMs === undefined) {
        throw new Error(`send art file ${path}: another attempt still holds it after ${tries} tries`)
      }

      await Bun.sleep(delayMs)
    }
  }

  private async planOf(attempt: Attempt, started: StartedRender): Promise<PlanOutput> {
    const startedMs = performance.now()
    const planned = await started.planned

    if (planned.kind !== 'planned') {
      const output = this.outputOf(attempt, 'plan', planned, startedMs)

      return output.kind === 'failure' ? output : failure('export-failed', 'the export ended without a plan')
    }

    console.log(`export plan: done after ${secondsSince(startedMs)} s`)

    const plan = readExportPlan(planned.plan)

    if (!plan) {
      return failure('export-failed', 'the plan is not an export plan')
    }

    const strayPath = [...plannedPaths(plan), ...plan.sets].find((path) => !isStorePath(path))

    if (strayPath !== undefined) {
      return failure('export-failed', `the plan names ${strayPath}, not a store path`)
    }

    return { kind: 'planned', plan }
  }

  private step(attempt: Attempt, args: string[], timeoutMs = this.deps.exportTimeoutMs): Promise<StepOutput> {
    const options = { timeoutMs, signal: attempt.leaseLost }

    return this.timed(attempt, commandOf(args), () => this.deps.exporter.run(args, options))
  }

  private async timed(attempt: Attempt, command: string, work: () => Promise<ExportRun>): Promise<StepOutput> {
    const startedMs = performance.now()

    return this.outputOf(attempt, command, await work(), startedMs)
  }

  // what a run that ended came to
  private outputOf(attempt: Attempt, command: string, run: ExportRun, startedMs: number): StepOutput {
    const ending = run.kind === 'exited' ? `exit ${run.exitCode}` : 'stopped'

    console.log(`export ${command}: ${ending} after ${secondsSince(startedMs)} s`)

    if (run.kind === 'stopped') {
      throw new LeaseLostError(`export ${command} for job ${attempt.job.jobId}: stopped`)
    }

    if (run.kind === 'timed-out') {
      return failure('export-failed', `export ${command} was stopped after ${run.timeoutMs} ms`)
    }

    // the export's own answer for a line without animations
    if (run.exitCode === 2) {
      return failure('no-animations', run.stderr.trim().slice(-500))
    }

    // and for a predraw that couldn't write some files, which it names on stdout
    if (run.exitCode === 3) {
      return failure('export-failed', failedFilesMessage(command, run.stdout))
    }

    // 137: killed from outside, most likely for the machine's memory, so another try may do better
    if (run.exitCode === 137) {
      return failure('worker-error', `export ${command} was killed`)
    }

    if (run.exitCode !== 0) {
      return failure('export-failed', `export ${command} exited with ${run.exitCode}: ${run.stderr.trim().slice(-400)}`)
    }

    for (const warning of warningsIn(run.stderr)) {
      console.warn(`export ${command} for job ${attempt.job.jobId}: ${warning}`)
    }

    return { kind: 'done', stdout: run.stdout }
  }
}

// the store's files but these
function writtenBeside(store: string, paths: string[]): string[] {
  const leftOut = new Set(paths)

  return listStore(store).filter((path) => !leftOut.has(path))
}

// the sha256 of a file's bytes, as the export names a set index's game by
function fileDigest(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

// the step as the log names it: `warm --list`, `predraw draw`
function commandOf(args: string[]): string {
  if (args[0] === 'predraw') {
    return `predraw ${args[1]}`
  }

  return args.includes('--list') ? `${args[0]} --list` : (args[0] ?? '')
}

// predraw draw and merge print `failed <path> <reason>` for each set, effect or merged group they couldn't write or
// find
function failedFilesMessage(command: string, stdout: string): string {
  const failed = stdout.split('\n').filter((line) => line.startsWith('failed '))

  return `${command} failed ${failed.length} files: ${failed.slice(0, 3).join('; ')}`.slice(0, 500)
}

// what a step that ended well still warns of. the export writes its progress to stderr too (a line a legend, a line
// of totals), and its readme says which lines a caller should log: the ones that start with `warning: `
const warningPrefix = 'warning: '

function warningsIn(stderr: string): string[] {
  const lines = stderr.split('\n').map((line) => line.trim())
  const warnings = lines.filter((line) => line.startsWith(warningPrefix))

  return warnings.map((warning) => warning.slice(warningPrefix.length, warningPrefix.length + 500))
}

// another attempt may own the job now, so this one stops before it sends anything more
function throwIfLeaseLost(attempt: Attempt): void {
  if (attempt.leaseLost.aborted) {
    throw new LeaseLostError(`art job ${attempt.job.jobId}: the lease was lost`)
  }
}

// the files the match shares with others, without its pre-drawn sets
function plannedPaths(plan: ExportPlan): string[] {
  return [...plan.groupPaths, plan.mapPath]
}

function secondsSince(startedMs: number): string {
  return ((performance.now() - startedMs) / 1000).toFixed(1)
}

function failure(code: ArtFailureCode, message: string): Failure {
  return { kind: 'failure', code, message }
}
