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
  private readonly waitingForRoom: Array<() => void> = []
  private isStopping = false

  constructor(
    private readonly processes: number,
    // past this many a loop waits for room, so the worker never holds more jobs than it can finish in a while
    private readonly mostWaiting: number,
  ) {}

  // resolves once the replay has its place in the queue
  async add(replay: OlderReplay): Promise<void> {
    while (this.waiting.length >= this.mostWaiting && !this.isStopping) {
      const room = Promise.withResolvers<void>()

      this.waitingForRoom.push(room.resolve)
      await room.promise
    }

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
    this.tellThereIsRoom()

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

    this.tellThereIsRoom()

    const played = logged(replay.play()).then(() => {
      this.playing.delete(played)
      this.playNext()
    })

    this.playing.add(played)
  }

  // each of them looks for itself whether there still is
  private tellThereIsRoom(): void {
    for (const resolve of this.waitingForRoom.splice(0)) {
      resolve()
    }
  }
}

async function logged(work: Promise<void>): Promise<void> {
  try {
    await work
  } catch (error) {
    console.error('replay worker:', error)
  }
}
