// the game's own thread. it steps when the page asks, and may wait for a missing piece without holding up the page
import type { StringSoFar } from '../combo/string-counter'
import { GAME_FILES, gameFileUrl } from './game-files'
import type { Answer, Ask } from './messages'
import { createPace } from './pace'
import { readPack } from './pack'
import type { Practice } from './practice'
import { createPractice } from './practice'
import type { StartedGame } from './started-game'
import { startGame } from './started-game'

type Opened = { game: StartedGame; practice: Practice }

// the rest of the saved game comes in between steps, a little at a time
const addMs = 3
const pace = createPace()
let opened: Promise<Opened> | undefined
// one ask at a time, also when the game has to start again halfway
let answered: Promise<void> = Promise.resolve()
let held = 0
let tapped = 0

const say = (answer: Answer) => {
  self.postMessage(answer)
}

async function fetchFile(url: string): Promise<Response> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`load ${url}: ${response.status}`)
  }

  return response
}

// the game can't go on without the piece it asked for, and a worker may wait for one
function fetchPieceFrom(url: string) {
  return (address: number, length: number) => {
    const request = new XMLHttpRequest()

    request.open('GET', url, false)
    request.setRequestHeader('Range', `bytes=${address}-${address + length - 1}`)
    request.responseType = 'arraybuffer'
    request.send()

    const piece: unknown = request.response

    // a server that doesn't do ranges would answer the whole 1.4 GB
    if (request.status !== 206 || !(piece instanceof ArrayBuffer) || piece.byteLength !== length) {
      throw new Error(`load ${length} bytes of ${url} at ${address}: ${request.status}`)
    }

    return new Uint8Array(piece)
  }
}

async function open(gameUrl: string): Promise<Opened> {
  const urlOf = (file: string) => gameFileUrl(gameUrl, file)

  const [module, save] = await Promise.all([
    WebAssembly.compileStreaming(fetchFile(urlOf(GAME_FILES.module))),
    fetchFile(urlOf(GAME_FILES.save)).then((response) => response.arrayBuffer()),
  ])

  const game = await startGame(module, readPack(save), fetchPieceFrom(urlOf(GAME_FILES.whole)))
  const practice = createPractice(game)

  say({ kind: 'ready' })

  // play goes on without it, piece by piece
  void fetchFile(urlOf(GAME_FILES.more))
    .then((response) => response.arrayBuffer())
    .then((more) => game.add(readPack(more)))
    .catch(() => undefined)

  return { game, practice }
}

function playPicture(practice: Practice, ask: Extract<Ask, { kind: 'picture' }>): StringSoFar[] | undefined {
  // a press shorter than a step still counts for one
  tapped = tapped | (ask.held & ~held)
  held = ask.held

  const steps = pace.due(ask.at, ask.speed)
  const strings: StringSoFar[] = []

  for (let done = 0; done < steps; done++) {
    const string = practice.step(held | tapped)

    tapped = 0

    if (string) {
      strings.push(string)
    }
  }

  return steps > 0 ? strings : undefined
}

function startOver(practice: Practice, ask: Extract<Ask, { kind: 'setup' | 'reset' }>): void {
  pace.clear()
  tapped = 0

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

    say({ kind: 'stepped', look: practice.look(), strings, turn: ask.turn, at, owed: pace.owed() })
  }

  game.addSome(addMs)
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
