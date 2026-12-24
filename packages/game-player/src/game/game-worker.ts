// the game's own thread. it steps when the page asks, and may wait for a missing piece without holding up the page
import type { Button, Game, StringSoFar } from '@brawltome/game-core'
import { openGame, webFiles } from '@brawltome/game-core'
import type { Answer, Ask, Held } from './messages'
import { createPace } from './pace'
import type { Practice } from './practice'
import { createPractice } from './practice'

type Opened = { game: Game; practice: Practice }

// the rest of the saved game comes in between steps, a little at a time
const restMs = 3
const pace = createPace()
let opened: Promise<Opened> | undefined
// one ask at a time, also when the game has to start again halfway
let answered: Promise<void> = Promise.resolve()
let heldBefore: Button[] = []
const tapped = new Set<Button>()

const say = (answer: Answer) => {
  self.postMessage(answer)
}

async function open(gameUrl: string): Promise<Opened> {
  const game = await openGame(webFiles(gameUrl), { isEarly: true })
  const practice = createPractice(game)

  say({ kind: 'ready' })

  return { game, practice }
}

// a press shorter than a step still counts for one
function withTapped({ buttons, isNeutralFirst }: Held): Held {
  const all = [...new Set([...buttons, ...tapped])]

  tapped.clear()

  return { buttons: all, isNeutralFirst }
}

function playPicture(practice: Practice, ask: Extract<Ask, { kind: 'picture' }>): StringSoFar[] | undefined {
  for (const button of ask.held.buttons) {
    if (!heldBefore.includes(button)) {
      tapped.add(button)
    }
  }

  heldBefore = ask.held.buttons

  const steps = pace.due(ask.at, ask.speed)
  const strings: StringSoFar[] = []

  for (let done = 0; done < steps; done++) {
    const string = practice.step(withTapped(ask.held))

    if (string) {
      strings.push(string)
    }
  }

  return steps > 0 ? strings : undefined
}

function startOver(practice: Practice, ask: Extract<Ask, { kind: 'setup' | 'reset' }>): void {
  pace.clear()
  tapped.clear()

  if (ask.kind === 'setup') {
    practice.change(ask.setup)
  } else {
    practice.reset()
  }
}

async function answer(ask: Exclude<Ask, { kind: 'open' }>): Promise<void> {
  if (!opened) {
    return
  }

  const { game, practice } = await opened
  let strings: StringSoFar[] | undefined = []

  try {
    if (ask.kind === 'picture') {
      strings = playPicture(practice, ask)
    } else {
      startOver(practice, ask)
    }
  } catch {
    // a game that stops starts over, rather than leave the player with none
    await game.restart()
    practice.reset()
    strings = []
  }

  if (strings) {
    const at = ask.kind === 'picture' ? ask.at : null

    say({ kind: 'stepped', moment: practice.moment(), strings, turn: ask.turn, at, owed: pace.owed() })
  }

  game.takeRest(restMs)
}

const stop = (error: unknown) => {
  say({ kind: 'stopped', error: error instanceof Error ? error.message : String(error) })
}

self.addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  if (data.kind === 'open') {
    opened = open(data.gameUrl)
    opened.catch(stop)

    return
  }

  answered = answered.then(() => answer(data)).catch(stop)
})
