// why a game takes no more steps. `over` is a match that ended, which a reset starts again. `crashed` takes a restart
export type StopReason = 'over' | 'crashed' | 'closed'

export class GameStopped extends Error {
  readonly reason: StopReason

  constructor(reason: StopReason, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'GameStopped'
    this.reason = reason
  }
}
