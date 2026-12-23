import type { FileSink } from 'bun'

// the brawlhalla-anims export bundle, see "Export format" in its README. each run is one process, killed once it runs
// out of time or its signal aborts

// stopped: killed because its signal aborted, or by its caller
export type ExportRun =
  | { kind: 'exited'; exitCode: number; stdout: string; stderr: string }
  | { kind: 'timed-out'; timeoutMs: number }
  | { kind: 'stopped' }

export type RunOptions = { timeoutMs: number; signal?: AbortSignal }

export type Planned = { kind: 'planned'; plan: string }

// a `render --plan-first` that runs: one process, so the game is opened once for the plan and the render. each of the
// two gets the whole timeout, and the wait between them doesn't count
export type StartedRender = {
  // the plan's line, or how the run ended before it printed one
  planned: Promise<Planned | ExportRun>
  // has it draw, once --have and the files it lists are there
  render(): Promise<ExportRun>
  // kills it if it still runs
  stop(): Promise<void>
}

export type Exporter = {
  run(args: string[], options: RunOptions): Promise<ExportRun>
  startRender(args: string[], options: RunOptions): StartedRender
}

export type ExporterConfig = {
  // the bundle's own node with its heap cap, then scripts/export.ts
  command: string[]
}

export function exportCommand(animsPath: string): string[] {
  // a 2v2 render peaks near 1.5 GB; the cap stops a runaway one before it takes the game processes' memory
  return [`${animsPath}/node/bin/node`, '--max-old-space-size=3072', `${animsPath}/scripts/export.ts`]
}

export function createExporter(config: ExporterConfig): Exporter {
  return {
    run: (args, options) => new ExportProcess([...config.command, ...args], options).ended,
    startRender: (args, options) => {
      const process = new ExportProcess([...config.command, ...args, '--plan-first'], options)

      return {
        planned: process.plan(),
        render: () => process.goOn(),
        stop: () => process.stop(),
      }
    },
  }
}

// both outputs are read from the start: a process whose pipe is full stops until somebody reads it
class ExportProcess {
  readonly ended: Promise<ExportRun>

  private readonly child: Bun.Subprocess<'pipe', 'pipe', 'pipe'>
  // null when it ended without printing a whole line
  private readonly firstLine = Promise.withResolvers<string | null>()
  private ending: 'timed-out' | 'stopped' | null = null
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    command: string[],
    private readonly options: RunOptions,
  ) {
    this.child = Bun.spawn(command, {
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    })

    this.startClock()
    this.ended = this.watch()
  }

  async plan(): Promise<Planned | ExportRun> {
    const plan = await this.firstLine.promise

    if (plan === null) {
      return this.ended
    }

    // until goOn starts it again
    clearTimeout(this.timer)

    return { kind: 'planned', plan }
  }

  async goOn(): Promise<ExportRun> {
    this.startClock()

    await tell(this.child.stdin, 'render\n')

    const run = await this.ended

    // the one started here, when the process had ended before
    clearTimeout(this.timer)

    return run
  }

  async stop(): Promise<void> {
    this.kill('stopped')

    await this.ended
  }

  private startClock(): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.kill('timed-out'), this.options.timeoutMs)
  }

  private kill(reason: 'timed-out' | 'stopped'): void {
    this.ending ??= reason
    this.child.kill('SIGKILL')
  }

  private async watch(): Promise<ExportRun> {
    const { signal, timeoutMs } = this.options
    const stop = () => this.kill('stopped')

    if (signal?.aborted) {
      stop()
    }

    signal?.addEventListener('abort', stop, { once: true })

    try {
      const [stdout, stderr, exitCode] = await Promise.all([
        this.readStdout(),
        new Response(this.child.stderr).text(),
        this.child.exited,
      ])

      if (this.ending === 'timed-out') {
        return { kind: 'timed-out', timeoutMs }
      }

      if (this.ending === 'stopped') {
        return { kind: 'stopped' }
      }

      return { kind: 'exited', exitCode, stdout, stderr }
    } finally {
      clearTimeout(this.timer)
      signal?.removeEventListener('abort', stop)
      this.firstLine.resolve(null)
    }
  }

  private async readStdout(): Promise<string> {
    const decoder = new TextDecoder()
    let text = ''

    for await (const chunk of this.child.stdout) {
      text += decoder.decode(chunk, { stream: true })

      const lineEnd = text.indexOf('\n')

      if (lineEnd !== -1) {
        this.firstLine.resolve(text.slice(0, lineEnd))
      }
    }

    return text
  }
}

// a process that ended already can't be told anything, and how it ended says why
async function tell(stdin: FileSink, text: string): Promise<void> {
  try {
    await stdin.write(text)
    await stdin.end()
  } catch {
    return
  }
}
