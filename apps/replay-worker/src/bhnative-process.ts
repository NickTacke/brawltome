import type { Subprocess } from 'bun'
import type { GameSource } from './game-source'
import { isRecord } from './json'

// one `bhnative replay ... --stdin` process: it answers each replay path it reads on stdin with one JSON line on
// stdout, in order

export type ReplayAnswer = {
  exit: number
  patch?: string
  replayVersion?: string
  gameVersion?: string
  raw: string
}

type Waiter = { resolve: (line: string) => void; reject: (error: Error) => void }

export class BhnativeProcess {
  // what the process said about its own game, learned from its answers
  patch: string | null = null
  gameVersion: string | null = null
  isAlive = true
  readonly exited: Promise<number>

  private readonly waiters: Waiter[] = []
  private queue: Promise<unknown> = Promise.resolve()

  private constructor(
    private readonly child: Subprocess<'pipe', 'pipe', 'pipe'>,
    readonly source: GameSource,
  ) {
    this.exited = child.exited.then((code) => {
      this.isAlive = false

      for (const waiter of this.waiters.splice(0)) {
        waiter.reject(new Error(`bhnative exited with ${code}`))
      }

      return code
    })
  }

  // resolves once it says it's ready, rejects if it exits or takes longer than readyTimeoutMs
  static async start(command: string[], source: GameSource, readyTimeoutMs = 300_000): Promise<BhnativeProcess> {
    const child = Bun.spawn([...command, ...source.args], {
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
      env: { ...process.env },
    })

    const started = new BhnativeProcess(child, source)
    const ready = waitForReady(child.stderr, source)

    const exitedEarly = started.exited.then((code) => {
      throw new Error(`bhnative for ${source.path} exited with ${code} before it was ready`)
    })

    try {
      const start = await withTimeout(Promise.race([ready, exitedEarly]), readyTimeoutMs)

      if (start === 'timed-out') {
        throw new Error(`bhnative for ${source.path} wasn't ready after ${readyTimeoutMs} ms`)
      }
    } catch (error) {
      child.kill()
      throw error
    }

    // never rejects: a failed read rejects the waiting replays itself, and an exit rejects them through exited
    void started.readAnswers()

    return started
  }

  // calls are answered one at a time, in order. the timeout starts when the replay reaches the game, not while it waits
  // behind others; a replay that runs out of time kills the process
  play(replayPath: string, timeoutMs: number): Promise<ReplayAnswer | 'timed-out'> {
    const answer = this.queue.then(() => this.send(replayPath, timeoutMs))

    this.queue = answer.catch(() => undefined)

    return answer
  }

  close(): void {
    this.child.kill()
  }

  private async send(replayPath: string, timeoutMs: number): Promise<ReplayAnswer | 'timed-out'> {
    if (!this.isAlive) {
      throw new Error('bhnative is no longer running')
    }

    const line = new Promise<string>((resolve, reject) => {
      this.waiters.push({ resolve, reject })
    })

    await this.child.stdin.write(`${replayPath}\n`)
    await this.child.stdin.flush()

    const answer = await withTimeout(line, timeoutMs)

    if (answer !== 'timed-out') {
      return this.learnFrom(answer)
    }

    // a game stuck in a loop never answers; killed at once, so the replays queued behind it fail fast instead of
    // waiting on it, and a late line can't be taken for theirs
    this.isAlive = false
    this.close()

    return 'timed-out'
  }

  private learnFrom(raw: string): ReplayAnswer {
    const parsed: unknown = JSON.parse(raw)

    if (!isRecord(parsed) || typeof parsed.exit !== 'number') {
      throw new Error(`bhnative for ${this.source.path} answered without an exit code: ${raw.slice(0, 200)}`)
    }

    const patch = typeof parsed.patch === 'string' ? parsed.patch : undefined
    const replayVersion = versionText(parsed.replayVersion)
    const gameVersion = versionText(parsed.gameVersion)
    const statsReplayVersion = isRecord(parsed.stats) ? versionText(parsed.stats.ReplayVersion) : undefined

    if (parsed.exit === 0 && patch) {
      this.patch = patch
      if (statsReplayVersion !== undefined) {
        this.gameVersion = statsReplayVersion
      }
    }

    if (parsed.exit === 3 && gameVersion) {
      this.gameVersion = gameVersion
    }

    return { exit: parsed.exit, patch, replayVersion, gameVersion, raw }
  }

  private async readAnswers(): Promise<void> {
    try {
      for await (const line of lines(this.child.stdout)) {
        this.waiters.shift()?.resolve(line)
      }
    } catch (error) {
      for (const waiter of this.waiters.splice(0)) {
        waiter.reject(new Error(`read bhnative answers for ${this.source.path}`, { cause: error }))
      }
    }
  }
}

// the versions come as numbers or text; either reads as text
function versionText(value: unknown): string | undefined {
  return typeof value === 'number' || typeof value === 'string' ? String(value) : undefined
}

async function waitForReady(stderr: ReadableStream<Uint8Array>, source: GameSource): Promise<void> {
  // stepped by hand: leaving a for-await would ask the reader to close, and that request waits behind the drain
  // below, which never finishes
  const reader = lines(stderr)

  for (;;) {
    const { value, done } = await reader.next()

    if (done) {
      throw new Error(`bhnative for ${source.path} closed its log before it was ready`)
    }

    if (value.includes(source.readyText)) {
      break
    }
  }

  // keep reading, so a full stderr pipe never blocks the game; its notes go to the worker's log
  void (async () => {
    for await (const line of reader) {
      console.error(`bhnative ${source.path}: ${line}`)
    }
  })()
}

async function* lines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string, void> {
  const decoder = new TextDecoder()
  let buffered = ''

  for await (const chunk of stream) {
    buffered += decoder.decode(chunk, { stream: true })

    let newline = buffered.indexOf('\n')

    while (newline !== -1) {
      const line = buffered.slice(0, newline).trim()

      buffered = buffered.slice(newline + 1)
      if (line) {
        yield line
      }

      newline = buffered.indexOf('\n')
    }
  }
}

async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T | 'timed-out'> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<'timed-out'>((resolve) => {
    timer = setTimeout(() => resolve('timed-out'), timeoutMs)
  })

  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}
