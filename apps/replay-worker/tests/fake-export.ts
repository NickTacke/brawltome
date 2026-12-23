// stands in for the brawlhalla-anims export (export.ts render --plan-first|warm|predraw, see its README). the line's
// fake field says what to do: ok (the default), no-animations, bad-plan, hang-plan, kill-after-plan, loud-render,
// crash-render, hang-render, kill-render. a warm for patch 11.01 never ends, one for 11.02 lists a path outside the
// store, and ones for 11.03 and 11.04 leave a level out, 11.04 with a very long reason. a predraw names four sets, one
// merged group of the two class sets and one effect; its draw for 11.01 draws the first and never ends, the one for
// 11.03 fails the last, and the merged group of 11.04 can't be written. a draw run without --shard writes the merged
// group itself, as the export's does. with --sets, a render names every set of the index but the class sets, which
// their merged group stands in for, cuts them down to one group of the match's own, and refuses an index of another set
// format or game file as the export does
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'

export const fakeGroups = [`art/${'1'.repeat(32)}.json`, `art/${'2'.repeat(32)}.json`]
export const fakeMap = `maps/${'4'.repeat(32)}.json`
export const fakeMapId = 136
export const warmGroup = `art/${'5'.repeat(32)}.json`
export const warmMaps = [`maps/${'6'.repeat(32)}.json`, `maps/${'7'.repeat(32)}.json`]
// what the export's warm writes to stderr for a level it can't read
export const warmSkip = 'warning: warm: Brawlhaven (map 7) is left out: read level layout: Bare.png has no W or H'
// the same with a reason far longer than the worker logs
export const longWarmSkip = `warning: warm: Brawlhaven (map 7) is left out: read level layout: ${'x'.repeat(600)}`
// a warning from a step that then fails, which the worker must not log as one
export const warningBeforeFailure = 'warning: map 136: no Bare.png in the game folder, its pieces are left out'

const warmSkipOfPatch: Record<string, string> = { '11.03': warmSkip, '11.04': longWarmSkip }

// the sets a predraw names: a skin's, a weapon skin's and two of a class's
export const fakeSets = [
  `art/${'a'.repeat(32)}.json`,
  `art/${'b'.repeat(32)}.json`,
  `art/${'c'.repeat(32)}.json`,
  `art/${'d'.repeat(32)}.json`,
]

// the merged group of the two class sets
export const fakeMerge = `art/${'e'.repeat(32)}.json`

// what a predraw draws: the sets and the one effect
export const fakeEffect = `art/${'f'.repeat(32)}.json`
export const fakeDrawnAhead = [...fakeSets, fakeEffect]

// the sets plan and render with --sets name: like the export's, the merged group in place of its class sets
export const fakeMatchSets = [...fakeSets.slice(0, 2), fakeMerge]

// the group a render from sets cuts out of them for its match, which the plan doesn't name
export const fakeCutGroup = `art/${'9'.repeat(32)}.json`

// the set format the fake export draws, and the game file each test game folder holds, which an index is named from
export const fakeSetFormat = 4
export const fakeGameFile = new TextEncoder().encode('FWS fake BrawlhallaAir.swf')

// the set index predraw name writes for a patch, and its store path
export function fakeSetIndex(
  patch: string,
  origin: { format?: number; game?: string } = {},
): { path: string; text: string } {
  const [skinSet, weaponSkinSet, idleSet, walkSet] = fakeSets

  const index = {
    format: origin.format ?? fakeSetFormat,
    drawing: 1,
    pixelsPerUnit: 1.2,
    patch,
    game: origin.game ?? createHash('sha256').update(fakeGameFile).digest('hex'),
    skins: { '1': skinSet, '2': 'nothing to draw' },
    weaponSkins: { '3': weaponSkinSet, '4': 'draw per look' },
    classes: { Unarmed: { Idle: { set: idleSet, bones: ['a_Body'] }, Walk: { set: walkSet, bones: ['a_Leg'] } } },
    merges: { [fakeMerge]: [idleSet, walkSet] },
    effects: { 'SFX_Fists.swf:a_Punch': fakeEffect },
  }

  const text = JSON.stringify(index)

  return { path: `sets/${createHash('sha256').update(text).digest('hex').slice(0, 32)}.json`, text }
}

// the base and its weights, named by their content
export function fakeSetSheets(path: string): Array<{ path: string; bytes: Uint8Array }> {
  return [fakeSheet(`${path} base`), fakeSheet(`${path} weights`)]
}

// named by its content, as the export names it
export function fakeSheet(path: string): { path: string; bytes: Uint8Array } {
  const bytes = new TextEncoder().encode(`RIFF\0\0\0\0WEBP${path}`)

  return { path: `sheets/${sha1Name(bytes)}.webp`, bytes }
}

// the animation pack every fake render writes
export function fakePack(): { path: string; bytes: Uint8Array } {
  const bytes = new TextEncoder().encode('pack')

  return { path: `anims/${sha1Name(bytes)}.bin`, bytes }
}

function sha1Name(bytes: Uint8Array): string {
  return createHash('sha1').update(bytes).digest('hex').slice(0, 16)
}

if (import.meta.main) {
  await main()
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      have: { type: 'string' },
      manifest: { type: 'string' },
      patch: { type: 'string' },
      list: { type: 'boolean' },
      index: { type: 'string' },
      sets: { type: 'string' },
      check: { type: 'boolean' },
      shard: { type: 'string' },
      'effect-pixels-per-unit': { type: 'string' },
      'plan-first': { type: 'boolean' },
    },
  })

  if (values['effect-pixels-per-unit'] && positionals.slice(0, 2).join(' ') !== 'predraw name') {
    fail('--effect-pixels-per-unit is for predraw name')
  }

  if (positionals[0] === 'predraw') {
    return predraw(positionals.slice(1), values)
  }

  const [command, gameFolder = ''] = positionals

  if (!existsSync(gameFolder)) {
    fail(`no game folder ${gameFolder}`)
  }

  // warm <game folder> <store>; render <game folder> <line> <store>
  if (command === 'warm') {
    return warm(positionals[2] ?? '', values)
  }

  const [linePath = '', store = ''] = positionals.slice(2)

  const line = JSON.parse(readFileSync(linePath, 'utf8').split('\n')[0] ?? '{}') as { fake?: string }

  if (line.fake === 'no-animations') {
    console.error(warningBeforeFailure)
    console.error('no animations in the line')
    process.exit(2)
  }

  const sets = values.sets ? setsOf(values.sets, gameFolder) : null

  if (line.fake === 'hang-plan') {
    await new Promise<never>(() => {})
  }

  plan(basename(gameFolder), line.fake === 'bad-plan', sets)

  if (line.fake === 'kill-after-plan') {
    process.kill(process.pid, 'SIGKILL')
  }

  if (!values['plan-first'] || !(await hearsGoAhead())) {
    fail('stdin never said "render"')
  }

  // more than a pipe holds, so it stops here unless somebody reads
  if (line.fake === 'loud-render') {
    writeSync(2, 'progress\n'.repeat(50_000))
  }

  if (line.fake === 'crash-render') {
    console.error(warningBeforeFailure)
    fail('boom')
  }

  if (line.fake === 'kill-render') {
    process.kill(process.pid, 'SIGKILL')
  }

  if (line.fake === 'hang-render') {
    await new Promise<never>(() => {})
  }

  render(store, values.have ?? '', values.manifest ?? '', sets)
}

async function hearsGoAhead(): Promise<boolean> {
  for await (const line of console) {
    return line === 'render'
  }

  return false
}

function plan(patch: string, isBad: boolean, sets: string[] | null): void {
  const paths = isBad ? [...fakeGroups, '../../outside.json'] : fakeGroups
  const groups = paths.map((path) => ({ fingerprint: path.slice(4, 36), path, kind: 'core' }))
  const map = { fingerprint: '4', path: fakeMap }

  console.log(JSON.stringify({ format: 3, patch, mapId: fakeMapId, groups, map, ...(sets ? { sets } : {}) }))
}

type FakeIndex = { skins: Record<string, string>; format: unknown; game: unknown }

// the sets a match of the index is drawn from. like the export, a render refuses an index of another set format
// or one named from another game file
function setsOf(indexFile: string, gameFolder: string): string[] {
  const index = JSON.parse(readFileSync(indexFile, 'utf8')) as FakeIndex

  if (!index.skins) {
    fail(`${indexFile} is not a set index`)
  }

  if (index.format !== fakeSetFormat) {
    fail(`--sets: ${indexFile} is format ${index.format}, not ${fakeSetFormat}`)
  }

  const gameFile = join(gameFolder, 'BrawlhallaAir.swf')
  const digest = existsSync(gameFile) ? createHash('sha256').update(readFileSync(gameFile)).digest('hex') : ''

  if (index.game !== digest) {
    fail(`--sets: ${indexFile} is named from another game than ${gameFolder}`)
  }

  return fakeMatchSets
}

// writes what --have lacks, as the export does, and reads what it has and the sets it names, so a store missing one
// of those fails
function render(store: string, haveFile: string, manifestPath: string, sets: string[] | null): void {
  const have = readHave(haveFile)

  for (const path of have) {
    if (!existsSync(join(store, path))) {
      fail(`the store lacks ${path}, which --have lists`)
    }
  }

  for (const path of sets ?? []) {
    if (!existsSync(join(store, path))) {
      fail(`set ${path} isn't in the store`)
    }
  }

  for (const path of [...fakeGroups, fakeMap].filter((path) => !have.has(path))) {
    writeDrawn(store, path)
  }

  const pack = fakePack()

  write(store, pack.path, pack.bytes)

  if (sets) {
    write(store, fakeCutGroup, new TextEncoder().encode(JSON.stringify({ format: 4, from: sets, sheets: [] })))
  }

  const manifest = sets
    ? { format: 4, map: { layout: fakeMap }, art: [fakeCutGroup, ...fakeGroups] }
    : { format: 3, map: { layout: fakeMap }, art: fakeGroups }

  writeFileSync(manifestPath, JSON.stringify(manifest))
  console.log(`${store}: wrote some files`)
}

async function warm(store: string, values: { have?: string; patch?: string; list?: boolean }): Promise<void> {
  const have = readHave(values.have)
  const paths = warmListOf(values.patch).filter((path) => !have.has(path))

  // the level it leaves out is said by the list and by the warm itself, as the export says it
  const skip = warmSkipOfPatch[values.patch ?? '']

  if (skip) {
    console.error(skip)
  }

  if (values.list) {
    for (const path of paths) {
      console.log(path)
    }

    return
  }

  // a warm that never ends, for the tests of its timeout
  if (values.patch === '11.01') {
    await new Promise<never>(() => {})
  }

  // the export's progress goes to stderr, a line a legend and then the totals
  console.error(`Bodvar: ${paths.length} art groups (0.1 s)`)

  for (const path of paths) {
    console.log(...writeDrawn(store, path, values.patch))
  }

  console.error(`${store}: wrote ${paths.length} files, ${have.size} given, 0 s`)
}

type PredrawValues = { patch?: string; index?: string; have?: string; shard?: string }

// predraw name <game folder> --patch <version> --index <file>; predraw draw <game folder> <store> --index <file>
// --have <file> [--shard i/n] [--check]; predraw merge <store> --index <file> --have <file>
async function predraw(args: string[], values: PredrawValues): Promise<void> {
  const [subcommand, gameFolder = '', store = ''] = args

  if (subcommand === 'merge') {
    return merge(gameFolder, values)
  }

  if (!existsSync(gameFolder)) {
    fail(`no game folder ${gameFolder}`)
  }

  if (!values.index) {
    fail('predraw needs --index')
  }

  if (subcommand === 'name') {
    const index = fakeSetIndex(values.patch ?? '')

    writeFileSync(values.index, index.text)
    console.log(index.path)

    return
  }

  const have = readHave(values.have)
  const patch = basename(gameFolder)
  const isInShard = shardOf(values.shard)
  const missing = fakeDrawnAhead.filter((path) => !have.has(path))
  const toDraw = fakeDrawnAhead.filter((path, position) => !have.has(path) && isInShard(position))
  const failed: string[] = []

  for (const path of toDraw) {
    if (patch === '11.03' && path === missing.at(-1)) {
      failed.push(path)
      continue
    }

    drawSet(store, path)

    // a draw that never ends, once it drew one set whole
    if (patch === '11.01') {
      await new Promise<never>(() => {})
    }
  }

  for (const path of failed) {
    console.log(`failed ${path} a piece needs 24 colours`)
  }

  const isMergeFailed = values.shard === undefined && !writeMerge(store, patch, have)

  if (failed.length > 0 || isMergeFailed) {
    process.exit(3)
  }
}

// a shard i/n takes every nth set, from the ith
function shardOf(shard: string | undefined): (position: number) => boolean {
  const [index = 1, count = 1] = (shard ?? '1/1').split('/').map(Number)

  return (position) => position % count === index - 1
}

// predraw merge <store> --index <file> --have <file>: the patch is the index's. like the export's, it fails each set
// and effect that neither the store nor --have has
function merge(store: string, values: PredrawValues): void {
  const index = JSON.parse(readFileSync(values.index ?? '', 'utf8')) as { patch: string }
  const have = readHave(values.have)
  const isMerged = writeMerge(store, index.patch, have)
  const lacking = fakeDrawnAhead.filter((path) => !have.has(path) && !existsSync(join(store, path)))

  for (const path of lacking) {
    console.log(`failed ${path} the store lacks it`)
  }

  if (!isMerged || lacking.length > 0) {
    process.exit(3)
  }
}

// false when the merged group isn't there and can't be written: a class set of it isn't in the store, or in 11.04
// two of them share a bone
function writeMerge(store: string, patch: string, have: Set<string>): boolean {
  if (have.has(fakeMerge) || existsSync(join(store, fakeMerge))) {
    return true
  }

  const members = fakeSets.slice(2)
  const missing = members.filter((path) => !existsSync(join(store, path)))

  if (missing.length > 0) {
    console.log(`failed ${fakeMerge} the store is missing ${missing.length} of its 2 class sets: ${missing.join(', ')}`)

    return false
  }

  if (patch === '11.04') {
    console.log(`failed ${fakeMerge} a_Body is in two of its class sets`)

    return false
  }

  const groups = members.map((path) => JSON.parse(readFileSync(join(store, path), 'utf8')) as { sheets: unknown[] })
  const body = { format: 4, sheets: groups.flatMap((group) => group.sheets), pieces: [], bones: {}, weapons: {} }

  write(store, fakeMerge, new TextEncoder().encode(JSON.stringify(body)))
  console.log(fakeMerge)

  return true
}

// a set's sheets first and its file last, as predraw draws them, so a set file means a whole set
function drawSet(store: string, path: string): void {
  const sheets = fakeSetSheets(path)

  for (const sheet of sheets) {
    write(store, sheet.path, sheet.bytes)
    console.log(sheet.path)
  }

  const [base, weights] = sheets.map((sheet) => sheet.path)
  const sheetRows = [{ src: base, w: 4, h: 4, bytes: 10, weights: [{ src: weights, bytes: 8 }] }]
  const body = { format: 4, sheets: sheetRows, pieces: [], bones: {}, weapons: {}, set: { kind: 'skin', drawing: 1 } }

  write(store, path, new TextEncoder().encode(JSON.stringify(body)))
  console.log(path)
}

function warmListOf(patch: string | undefined): string[] {
  if (patch === '11.02') {
    return [warmGroup, '../../outside.json']
  }

  if (patch !== undefined && patch in warmSkipOfPatch) {
    return [warmGroup, ...warmMaps.slice(0, 1)]
  }

  return [warmGroup, ...warmMaps]
}

// an art group or map file and its sheet; a map file says its id and patch, as the export's do
function writeDrawn(store: string, path: string, patch = '11.00'): string[] {
  const sheet = fakeSheet(path)
  const mapId = path === fakeMap ? fakeMapId : Number.parseInt(path.slice(5, 6), 16)
  const body = path.startsWith('maps/') ? { mapId, patch, background: sheet.path } : { sheets: [sheet.path] }

  write(store, path, new TextEncoder().encode(JSON.stringify(body)))
  write(store, sheet.path, sheet.bytes)

  return [path, sheet.path]
}

function write(store: string, path: string, bytes: Uint8Array): void {
  mkdirSync(dirname(join(store, path)), { recursive: true })
  writeFileSync(join(store, path), bytes)
}

function readHave(haveFile: string | undefined): Set<string> {
  if (!haveFile) {
    return new Set()
  }

  return new Set(readFileSync(haveFile, 'utf8').split('\n').filter(Boolean))
}

function fail(message: string): never {
  console.error(`export: ${message}`)
  process.exit(1)
}
