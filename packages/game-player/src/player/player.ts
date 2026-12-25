// one player on a page. it loops a combo's recording until someone clicks it, and then the page's game goes on from the
// same start. out of view it does nothing
import type { StringSoFar } from '@brawltome/game-core'
import type { Verdict } from '../combo/attempt'
import type { Combo } from '../combo/combo'
import { loadCombo } from '../combo/combo'
import type { Exercise } from '../exercise/exercise'
import { loadExercise } from '../exercise/exercise'
import type { Setup } from '../game/messages'
import type { InputSettings } from '../input/held-buttons'
import type { Room } from '../picture/camera'
import type { GameOnPage } from './game-on-page'
import type { LivePlay } from './live-play'
import { startLivePlay } from './live-play'
import { createRecording } from './recording'
import type { Filmed, Reel } from './reel'
import { createReel } from './reel'
import type { Screen } from './screen'
import { createScreen } from './screen'

export type PlayerState = 'watching' | 'loading' | 'playing' | 'failed'

// what the page can change while it plays. the setup is for free play
export type PlayerSettings = InputSettings & Setup & { speed: number }

export type PlayerEvents = {
  onState: (state: PlayerState) => void
  // how much of the game is in while it loads, in whole percents
  onLoaded: (percent: number) => void
  // what it shows now, once it is in
  onShown: (shown: Combo | Exercise) => void
  // which of its inputs to light: the one its recording presses, or those the player did so far
  onLit: (inputs: readonly number[]) => void
  // null once nobody plays any more
  onVerdict: (verdict: Verdict | null) => void
  // what it said of the try before is old from here on
  onNextTry: () => void
  onString: (string: StringSoFar) => void
  onError: (error: Error) => void
}

export type PlayerOptions = {
  // the player leaves it once it stops
  page: GameOnPage
  // one of the two, or free play without either
  comboId: string | undefined
  exerciseId?: string | undefined
  // whether the canvas still shows the player before, which stays until this one has a whole picture
  isAfterAnother: boolean
  // whether the game's files come in before a click
  isPreloaded: () => boolean
  settings: () => PlayerSettings
  events: PlayerEvents
}

type Shown = Filmed & { recorded: Combo | Exercise }

// what free play shows until it starts: the two of them standing there
const standingId = 'standing'
const comboRoom: Room = { leastWidth: 1150, around: 640, staysAfterKnockout: true }
const freePlayRoom: Room = { leastWidth: 1350, around: 760 }
const visibleShare = 0.15

const isExercise = (recorded: Combo | Exercise): recorded is Exercise => 'rule' in recorded

const isSameSetup = (one: Setup, other: Setup) =>
  one.weapon === other.weapon && one.damage === other.damage && one.opponent === other.opponent

const errorOf = (error: unknown) => (error instanceof Error ? error : new Error(String(error)))

export class Player {
  private readonly options: PlayerOptions
  private readonly page: GameOnPage
  private readonly screen: Screen
  private readonly reel: Reel
  private readonly observer: IntersectionObserver
  private shown: Shown | undefined
  private loading: Promise<Shown | undefined> | undefined
  private live: LivePlay | undefined
  // whether the game's own pictures are on the screen yet
  private isLiveShown = false
  private isWanted = false
  private isStopped = false
  private state: PlayerState = 'watching'
  private loadedPercent = 0
  private frame = 0

  constructor(canvas: HTMLCanvasElement, options: PlayerOptions) {
    const { page, events } = options

    this.options = options
    this.page = page
    this.screen = createScreen(canvas, this.isFreePlay() ? freePlayRoom : comboRoom, events.onError)
    this.reel = createReel(this.screen, events.onLit)
    this.observer = new IntersectionObserver(([entry]) => this.see(entry.isIntersecting), { threshold: visibleShare })
    this.observer.observe(canvas)
  }

  play(): void {
    if (!this.isWatching()) {
      return
    }

    this.isWanted = true
    this.reel.hold()
    this.tellLoaded()
    this.turn('loading')

    this.begin().catch((error: unknown) => {
      this.tell(error)
      this.giveUp()
    })
  }

  // what a click does for who can't play: a combo that didn't load is tried again
  lookAgain(): void {
    if (this.state === 'failed') {
      this.turn('watching')
      void this.load()
    }
  }

  // whether nobody plays it or waits for it to load
  isWatching(): boolean {
    return !this.live && !this.isWanted
  }

  leave(): void {
    if (this.live) {
      this.live.leave()
    } else if (this.isWanted) {
      this.watchAgain('watching')
    }

    this.isWanted = false
  }

  startOver(): void {
    this.live?.startOver()
  }

  // free play goes on with what the settings say now
  applySettings(): void {
    this.changeSetup().catch((error: unknown) => this.tell(error))
  }

  stop(): void {
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    this.leave()
    this.page.leave()
    this.isStopped = true
  }

  private isFreePlay(): boolean {
    return this.options.comboId === undefined && this.options.exerciseId === undefined
  }

  // of a player that is gone nobody wants to hear
  private tell(error: unknown): void {
    if (!this.isStopped) {
      this.options.events.onError(errorOf(error))
    }
  }

  private turn(state: PlayerState): void {
    this.state = state
    this.options.events.onState(state)
  }

  private tellLoaded(): void {
    const percent = this.page.loadedPercent()

    if (percent !== this.loadedPercent) {
      this.loadedPercent = percent
      this.options.events.onLoaded(percent)
    }
  }

  private giveUp(): void {
    if (this.isWanted) {
      this.isWanted = false
      this.watchAgain('failed')
    }
  }

  private see(isInView: boolean): void {
    cancelAnimationFrame(this.frame)

    if (isInView) {
      this.frame = requestAnimationFrame(this.draw)
      void this.load()
    } else {
      this.leave()
    }
  }

  private readonly draw = (nowMs: number): void => {
    this.frame = requestAnimationFrame(this.draw)

    if (this.state === 'loading') {
      this.tellLoaded()
    }

    if (!this.shown) {
      return
    }

    const { speed } = this.options.settings()
    const moment = this.live?.picture(nowMs, speed)

    if (!moment) {
      this.reel.show(this.shown, nowMs, speed)

      return
    }

    if (!this.isLiveShown) {
      this.isLiveShown = true
      this.screen.cut()
    }

    this.screen.show(moment, this.shown.art.art, nowMs)
  }

  // undefined for a load that failed, which is told of here. the next click or the next time it comes into view tries
  // it again
  private load(): Promise<Shown | undefined> {
    this.loading ??= this.loadShown().catch((error: unknown) => {
      this.loading = undefined
      this.tell(error)

      // who clicked is told by what waits for it
      if (!this.isStopped && this.isWatching()) {
        this.turn('failed')
      }

      return undefined
    })

    return this.loading
  }

  private async loadShown(): Promise<Shown | undefined> {
    const { comboId, exerciseId } = this.options
    const { address } = this.page
    const loading = exerciseId ? loadExercise(address, exerciseId) : loadCombo(address, comboId ?? standingId)
    const [recorded, art] = await Promise.all([loading, this.page.art()])

    if (this.isStopped) {
      return undefined
    }

    const shown = { recorded, art, recording: createRecording(recorded, art.reader) }
    const loadingLooks = art.loadMatches(shown.recording.matches)

    if (this.options.isAfterAnother) {
      await loadingLooks
    }

    this.present(shown)
    await loadingLooks
    this.reel.start()

    if (!this.isStopped && this.options.isPreloaded()) {
      this.page.preload()
    }

    return shown
  }

  // nothing of a player that stopped while its art came in
  private present(shown: Shown): void {
    if (this.isStopped) {
      return
    }

    this.shown = shown
    this.options.events.onShown(shown.recorded)

    if (this.state === 'failed') {
      this.turn('watching')
    }
  }

  private setupOf({ recorded }: Shown): Setup {
    const { weapon, damage, opponent } = this.options.settings()

    if (this.isFreePlay()) {
      return { weapon, damage, opponent }
    }

    const setup: Setup = { weapon: recorded.weapon, damage: recorded.damage, opponent: 'stands' }

    if (!isExercise(recorded)) {
      return setup
    }

    const { start, rule, withinSteps } = recorded

    return { ...setup, exercise: { start, opponent: recorded.opponent, rule, withinSteps } }
  }

  private async changeSetup(): Promise<void> {
    const { live, shown } = this

    if (!live || !shown || !this.isFreePlay()) {
      return
    }

    const setup = this.setupOf(shown)

    await shown.art.loadWeapon(setup.weapon)

    // the settings may have changed again meanwhile, and that change does the rest
    if (live === this.live && isSameSetup(setup, this.setupOf(shown))) {
      live.change(setup)
    }
  }

  private async begin(): Promise<void> {
    // both load at once, and one that fails says so without waiting for the other
    const loadingGame = this.loadGame()

    loadingGame.catch(() => undefined)

    const shown = await this.load()

    if (!shown) {
      this.giveUp()

      return
    }

    await loadingGame

    const setup = this.setupOf(shown)

    await shown.art.loadWeapon(setup.weapon)

    // they may have clicked elsewhere meanwhile
    if (!this.isWanted) {
      return
    }

    this.isWanted = false
    this.live = this.startLive(shown, setup)

    // the settings may have changed while the art came in
    if (!isSameSetup(setup, this.setupOf(shown))) {
      this.applySettings()
    }
  }

  private async loadGame(): Promise<void> {
    await this.page.finishPreload()

    if (this.isWanted) {
      this.page.game.load()
    }
  }

  private startLive({ recorded, art }: Shown, setup: Setup): LivePlay {
    const { events, settings } = this.options

    return startLivePlay({
      game: this.page.game,
      reader: art.reader,
      setup,
      tried: isExercise(recorded) ? { inputs: recorded.inputs, moves: [] } : recorded,
      exercise: isExercise(recorded) ? recorded : undefined,
      input: settings,
      onReady: () => {
        this.turn('playing')
        art.loadRest().catch((error: unknown) => this.tell(error))
      },
      onString: events.onString,
      onDone: (count) => events.onLit(recorded.inputs.slice(0, count).map((_, index) => index)),
      onVerdict: events.onVerdict,
      onStartOver: () => {
        this.screen.cut()
        events.onNextTry()
      },
      onLeft: () => this.watchAgain('watching'),
      onCrashed: events.onError,
      onFailed: (error) => {
        events.onError(error)
        this.watchAgain('failed')
      },
    })
  }

  private watchAgain(state: PlayerState): void {
    this.live = undefined
    this.isLiveShown = false
    this.reel.goOn()
    // out of view the recording doesn't do it
    this.options.events.onLit([])
    this.options.events.onVerdict(null)
    this.turn(state)
  }
}
