// the replays of older patches, waiting for the few processes that play those. a loop hands its replay over and claims
// the next one, so twenty old replays don't keep a new one waiting for minutes

export type OlderReplay = {
  // both handle the replay to its end, and only throw what is worth a line in the log
  play: () => Promise<void>
  giveBack: () => Promise<void>
}

export class OlderReplays {
  private readonly waiting: OlderReplay[] = []
  private readonly playing = new Set<Promise<void>>()
  private isStopping = false

  constructor(private readonly processes: number) {}

  hasWaiting(): boolean {
    return this.waiting.length > 0
  }

  async add(replay: OlderReplay): Promise<void> {
    if (this.isStopping) {
      await logged(replay.giveBack())

      return
    }

    this.waiting.push(replay)
    this.playNext()
  }

  // gives back what waits, and resolves once the replays playing are answered
  async stop(): Promise<void> {
    this.isStopping = true

    await Promise.all(this.waiting.splice(0).map((replay) => logged(replay.giveBack())))
    await Promise.all(this.playing)
  }

  private playNext(): void {
    if (this.playing.size >= this.processes) {
      return
    }

    const replay = this.waiting.shift()

    if (!replay) {
      return
    }

    const played = logged(replay.play()).then(() => {
      this.playing.delete(played)
      this.playNext()
    })

    this.playing.add(played)
  }
}

async function logged(work: Promise<void>): Promise<void> {
  try {
    await work
  } catch (error) {
    console.error('replay worker:', error)
  }
}
