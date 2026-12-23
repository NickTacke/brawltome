import { join } from 'node:path'
import type { ReplayAnswer } from './bhnative-process'
import { BhnativeProcess } from './bhnative-process'
import { listPatches } from './game-folders'
import type { GameSource } from './game-source'
import { gameFolderSource, librarySource, readLibraryPatches } from './game-source'

// the bh-native processes the worker plays replays on: a few for the newest patch, which nearly every replay is
// from, and one for older patches: any patch in the library, or only the previous one without a library

export type PoolConfig = {
  command: string[]
  gameRoot: string
  // where bh-native's library of patches would be
  libraryPath: string
  newestProcesses: number
  olderProcesses: number
  build: string
  // a replay with no answer by then fails, and its process is replaced
  replayTimeoutMs: number
  // how long to wait before starting a process again after it failed to start
  restartDelayMs: number
}

export type PlayAnswer =
  | { kind: 'line'; raw: string }
  | { kind: 'failure'; code: 'patch-not-supported' | 'worker-error'; message: string }

type Slot = {
  source: GameSource
  live: BhnativeProcess | null
  inFlight: number
}

type RawAnswer = ({ kind: 'answer' } & ReplayAnswer) | Extract<PlayAnswer, { kind: 'failure' }>

// bh-native's exit codes that say nothing about the replay itself; the api reads the others off the line
const exitOtherPatch = 3
const exitGameNotReady = 7

// a game that didn't start is the worker's fault, so the api tries the replay again
function toPlayAnswer(answer: RawAnswer): PlayAnswer {
  if (answer.kind === 'failure') {
    return answer
  }

  if (answer.exit === exitGameNotReady) {
    return { kind: 'failure', code: 'worker-error', message: answer.raw.slice(0, 500) }
  }

  return { kind: 'line', raw: answer.raw }
}

function notSupported(replayVersion: string): PlayAnswer {
  return {
    kind: 'failure',
    code: 'patch-not-supported',
    message: `no game plays replay version ${replayVersion}`,
  }
}

type OlderSlots = {
  slots: Slot[]
  // empty when only the previous patch plays
  libraryPatches: string[]
}

async function startSlots(config: PoolConfig, source: GameSource, count: number): Promise<Slot[]> {
  const starting = Array.from({ length: count }, () => BhnativeProcess.start(config.command, source))
  const started = await Promise.allSettled(starting)
  const processes = started.flatMap((start) => (start.status === 'fulfilled' ? [start.value] : []))
  const failed = started.find((start) => start.status === 'rejected')

  // those that did start would go on holding their game
  if (failed) {
    for (const process of processes) {
      process.close()
    }

    throw failed.reason
  }

  return processes.map((process) => ({
    source,
    live: process,
    inFlight: 0,
  }))
}

// from the library, else the previous patch from its folder. nearly every replay is from those two patches, so a
// broken library is only logged, and never stops the worker
async function startOlder(config: PoolConfig, previous: string | undefined): Promise<OlderSlots> {
  if (config.olderProcesses === 0) {
    return { slots: [], libraryPatches: [] }
  }

  try {
    const libraryPatches = readLibraryPatches(config.libraryPath, config.gameRoot)

    if (libraryPatches && previous !== undefined && !libraryPatches.includes(previous)) {
      throw new Error(`${config.libraryPath} lacks patch ${previous}, the one before the newest: add it`)
    }

    if (libraryPatches) {
      const slots = await startSlots(config, librarySource(config.libraryPath), config.olderProcesses)

      return { slots, libraryPatches }
    }
  } catch (error) {
    console.error(`no older patches but ${previous ?? 'none'}, as the library can't be used:`, error)
  }

  if (previous === undefined) {
    return { slots: [], libraryPatches: [] }
  }

  const slots = await startSlots(config, gameFolderSource(join(config.gameRoot, previous)), config.olderProcesses)

  return { slots, libraryPatches: [] }
}

export class ProcessPool {
  private isClosing = false

  private constructor(
    private readonly config: PoolConfig,
    private readonly newest: Slot[],
    private readonly older: Slot[],
    // what the older slots can play from the library
    private readonly libraryPatches: string[],
  ) {}

  static async start(config: PoolConfig): Promise<ProcessPool> {
    const [newest, previous] = listPatches(config.gameRoot)

    if (!newest) {
      throw new Error(`no game folders in ${config.gameRoot}`)
    }

    const [newestSlots, older] = await Promise.all([
      startSlots(config, gameFolderSource(join(config.gameRoot, newest)), config.newestProcesses),
      startOlder(config, previous),
    ])

    const pool = new ProcessPool(config, newestSlots, older.slots, older.libraryPatches)

    for (const slot of pool.slots()) {
      if (slot.live) {
        pool.watch(slot, slot.live)
      }
    }

    return pool
  }

  // whether a process for the newest patch is running
  isReady(): boolean {
    return this.newest.some((slot) => slot.live !== null)
  }

  // older-patch: bh-native says the replay isn't from the newest one, so playOnOlder is next
  async playOnNewest(replayPath: string): Promise<PlayAnswer | { kind: 'older-patch'; replayVersion: string }> {
    const answer = await this.playOn(this.newest, replayPath)

    if (answer.kind === 'answer' && answer.exit === exitOtherPatch) {
      return { kind: 'older-patch', replayVersion: answer.replayVersion ?? 'unknown' }
    }

    return toPlayAnswer(answer)
  }

  async playOnOlder(replayPath: string, replayVersion: string): Promise<PlayAnswer> {
    if (this.older.length === 0) {
      return notSupported(replayVersion)
    }

    const answer = await this.playOn(this.older, replayPath)

    if (answer.kind === 'answer' && answer.exit === exitOtherPatch) {
      return notSupported(answer.replayVersion ?? replayVersion)
    }

    return toPlayAnswer(answer)
  }

  // patches: those with a process of their own. libraryPatches: those loaded when a replay needs them. a process that
  // hasn't answered yet counts by its folder's name, so a restarted worker still reports the patch it can play
  report(): { build: string; patches: string[]; libraryPatches: string[] } {
    const patches = new Set<string>()

    for (const slot of this.slots()) {
      if (slot.source.patch !== null && slot.live) {
        patches.add(slot.live.patch ?? slot.source.patch)
      }
    }

    return { build: this.config.build, patches: [...patches], libraryPatches: this.libraryPatches }
  }

  // what playOnOlder can play
  olderPatches(): string[] {
    const newest = new Set(this.newest.map((slot) => slot.source.patch))
    const { patches, libraryPatches } = this.report()

    return [...patches, ...libraryPatches].filter((patch) => !newest.has(patch))
  }

  private slots(): Slot[] {
    return [...this.newest, ...this.older]
  }

  runningCount(): number {
    return this.slots().filter((slot) => slot.live !== null).length
  }

  close(): void {
    this.isClosing = true

    for (const slot of this.slots()) {
      slot.live?.close()
    }
  }

  private async playOn(group: Slot[], replayPath: string): Promise<RawAnswer> {
    const running = group.flatMap((slot) => (slot.live !== null ? [{ slot, process: slot.live }] : []))

    if (running.length === 0) {
      return { kind: 'failure', code: 'worker-error', message: 'no bh-native process is running' }
    }

    // the running process with the fewest replays in flight
    const { slot, process } = running.reduce((fewest, candidate) =>
      candidate.slot.inFlight < fewest.slot.inFlight ? candidate : fewest,
    )

    slot.inFlight += 1

    try {
      const answer = await process.play(replayPath, this.config.replayTimeoutMs)

      if (answer === 'timed-out') {
        // the process killed itself; out of the slot at once, so nothing more is sent to it, and its exit starts a
        // fresh one
        if (slot.live === process) {
          slot.live = null
        }

        return { kind: 'failure', code: 'worker-error', message: `no answer within ${this.config.replayTimeoutMs} ms` }
      }

      return { kind: 'answer', ...answer }
    } catch (error) {
      return { kind: 'failure', code: 'worker-error', message: String(error).slice(0, 500) }
    } finally {
      slot.inFlight -= 1
    }
  }

  // puts a running process in its slot and starts a new one when it exits
  private watch(slot: Slot, process: BhnativeProcess): void {
    slot.live = process

    void process.exited.then(() => {
      slot.live = null

      return this.restart(slot)
    })
  }

  private async restart(slot: Slot): Promise<void> {
    while (!this.isClosing && !(await this.startIn(slot))) {
      await Bun.sleep(this.config.restartDelayMs)
    }
  }

  // whether a process started and took the slot
  private async startIn(slot: Slot): Promise<boolean> {
    try {
      this.watch(slot, await BhnativeProcess.start(this.config.command, slot.source))

      return true
    } catch (error) {
      console.error(`bh-native for ${slot.source.path} didn't start again:`, error)

      return false
    }
  }
}
