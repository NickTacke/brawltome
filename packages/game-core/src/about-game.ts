import type { Slot } from './moment'

// raised when files of an older or newer kind can't be read by the same code
const FILES_FORMAT = 3

export type AboutPlayer = {
  slot: Slot
  // the legend's
  name: string
  // what they hold when the game starts
  weapon: string
  // every weapon they can start with, and the animation class they move in with it
  weapons: Record<string, string>
}

// what a game's files say about themselves
export type AboutGame = {
  format: number
  patch: string
  // how long it can be played for sure before the saved match is over
  steps: number
  players: AboutPlayer[]
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function isAbout(value: Record<string, unknown>): value is AboutGame {
  return typeof value.patch === 'string' && typeof value.steps === 'number' && Array.isArray(value.players)
}

export function readAbout(value: unknown): AboutGame {
  if (!isRecord(value) || typeof value.format !== 'number') {
    throw new Error("these files don't say what game they are")
  }

  if (value.format !== FILES_FORMAT) {
    const age = value.format > FILES_FORMAT ? 'newer' : 'older'

    throw new Error(`these are ${age} game files (format ${value.format}) than this version reads (${FILES_FORMAT})`)
  }

  if (!isAbout(value)) {
    throw new Error('these game files leave out what is in them')
  }

  return value
}
