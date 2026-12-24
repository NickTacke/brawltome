// one player on a page. it loops a combo's recording until someone clicks it, and then the page's game goes on from the
// same start. out of view it does nothing
import type { Verdict } from '../combo/attempt'
import type { Combo } from '../combo/combo'
import { loadCombo } from '../combo/combo'
import type { StringSoFar } from '../combo/string-counter'
import type { Opponent } from '../game/opponent'
import { sharedGameAt } from '../game/shared-game'
import type { InputSettings } from '../input/held-buttons'
import type { Room } from '../picture/camera'
import type { GameArt } from '../picture/game-art'
import { gameArtAt } from '../picture/game-art'
import type { LivePlay } from './live-play'
import { startLivePlay } from './live-play'
import type { Recording } from './recording'
import { createRecording } from './recording'
import { createScreen } from './screen'

export type PlayerState = 'watching' | 'loading' | 'playing' | 'failed'

// what the page can change while it plays
export type PlayerSettings = InputSettings & {
  speed: number
  // for free play
  weapon: string
  damage: number
  opponent: Opponent
}

export type PlayerEvents = {
  onState: (state: PlayerState) => void
  onCombo: (combo: Combo) => void
  onPress: (index: number) => void
  onVerdict: (verdict: Verdict | null) => void
  onString: (string: StringSoFar) => void
  onError: (error: Error) => void
}

type PlayerOptions = {
  gameUrl: string
  // free play without one
  comboId: string | undefined
  settings: () => PlayerSettings
  events: PlayerEvents
}

type Shown = { combo: Combo; art: GameArt; recording: Recording }

// what free play shows until it starts: the two of them standing there
const standingId = 'standing'
const comboRoom: Room = { leastWidth: 1150, around: 640 }
const freePlayRoom: Room = { leastWidth: 1350, around: 760 }
const visibleShare = 0.15

type Setup = Pick<PlayerSettings, 'weapon' | 'damage' | 'opponent'>

const isSameSetup = (one: Setup, other: Setup) =>
  one.weapon === other.weapon && one.damage === other.damage && one.opponent === other.opponent

const errorOf = (error: unknown) => (error instanceof Error ? error : new Error(String(error)))

async function loadShown(gameUrl: string, comboId: string): Promise<Shown> {
  const [combo, art] = await Promise.all([loadCombo(gameUrl, comboId), gameArtAt(gameUrl)])

  return { combo, art, recording: createRecording(combo, art.reader) }
}

export function createPlayer(canvas: HTMLCanvasElement, { gameUrl, comboId, settings, events }: PlayerOptions) {
  const game = sharedGameAt(gameUrl)
  const screen = createScreen(canvas, comboId === undefined ? freePlayRoom : comboRoom, events.onError)
  let shown: Shown | undefined
  let loading: Promise<void> | undefined
  let live: LivePlay | undefined
  let isLive = false
  let isWanted = false
  // when the recording started, once everything it shows is in. it stands still until then
  let startedAt: number | null = null
  let frame = 0

  const watchAgain = (state: PlayerState) => {
    live = undefined
    isLive = false
    startedAt = startedAt === null ? null : performance.now()
    screen.cut()
    events.onVerdict(null)
    events.onState(state)
  }

  const showRecording = ({ recording, art }: Shown, nowMs: number) => {
    const elapsedMs = startedAt === null ? 0 : nowMs - startedAt

    if (recording.isOver(elapsedMs)) {
      startedAt = nowMs
      screen.cut()
    }

    screen.show(recording.at(elapsedMs), art.art, nowMs)
    events.onPress(startedAt === null ? -1 : recording.pressAt(elapsedMs))
  }

  const draw = (nowMs: number) => {
    frame = requestAnimationFrame(draw)

    if (!shown) {
      return
    }

    const moment = live?.picture(nowMs, settings().speed)

    if (!moment) {
      showRecording(shown, nowMs)

      return
    }

    // the first picture of the game itself
    if (!isLive) {
      isLive = true
      screen.cut()
      events.onPress(-1)
    }

    screen.show(moment, shown.art.art, nowMs)
  }

  const load = async () => {
    shown = await loadShown(gameUrl, comboId ?? standingId)
    events.onCombo(shown.combo)
    await shown.art.loadMatches(shown.recording.matches)
    startedAt = performance.now()
  }

  // a load that failed is tried again by the next click or the next time it comes into view
  const loadOnce = () => {
    loading ??= load().catch((error: unknown) => {
      loading = undefined
      events.onError(errorOf(error))
      throw error
    })

    return loading
  }

  const leave = () => {
    if (live) {
      live.leave()
    } else if (isWanted) {
      events.onState('watching')
    }

    isWanted = false
  }

  const setupOf = ({ combo }: Shown): Setup => {
    const { weapon, damage, opponent } = settings()

    return comboId === undefined
      ? { weapon, damage, opponent }
      : { weapon: combo.weapon, damage: combo.damage, opponent: 'stands' }
  }

  // free play goes on with what the settings say now, once that weapon's art is in
  const applySettings = async () => {
    if (!live || !shown || comboId !== undefined) {
      return
    }

    const setup = setupOf(shown)

    await shown.art.loadWeapon(setup.weapon)

    // they may have changed again meanwhile, and that change does the rest
    if (live && isSameSetup(setup, setupOf(shown))) {
      live.change(setup)
      screen.cut()
    }
  }

  const begin = async () => {
    // both load at once
    game.load()
    await loadOnce()

    if (!shown) {
      return
    }

    const { combo, art } = shown
    const setup = setupOf(shown)

    await art.loadWeapon(setup.weapon)

    // they may have clicked elsewhere meanwhile
    if (!isWanted) {
      return
    }

    isWanted = false

    live = startLivePlay({
      game,
      reader: art.reader,
      setup,
      moves: combo.moves,
      input: settings,
      onReady: () => events.onState('playing'),
      onString: events.onString,
      onVerdict: events.onVerdict,
      onStartOver: () => {
        screen.cut()
        events.onVerdict(null)
      },
      onLeft: () => watchAgain('watching'),
      onFailed: (error) => {
        events.onError(error)
        watchAgain('failed')
      },
    })

    // the settings may have changed while the art came in
    if (!isSameSetup(setup, setupOf(shown))) {
      await applySettings()
    }
  }

  const play = () => {
    if (live || isWanted) {
      return
    }

    isWanted = true
    events.onState('loading')

    begin().catch((error: unknown) => {
      isWanted = false
      events.onError(errorOf(error))
      events.onState('failed')
    })
  }

  const observer = new IntersectionObserver(
    ([entry]) => {
      cancelAnimationFrame(frame)

      if (!entry.isIntersecting) {
        leave()

        return
      }

      frame = requestAnimationFrame(draw)
      loadOnce().catch(() => undefined)
    },
    { threshold: visibleShare },
  )

  observer.observe(canvas)

  return {
    play,
    leave,
    startOver: () => live?.startOver(),
    applySettings,
    stop: () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      leave()
    },
  }
}

export type Player = ReturnType<typeof createPlayer>
