// the exercises, with a try that does it and the ones that must not count. all of them were played in the game first
import type { Button, Press } from '@brawltome/game-core'
import type { ExerciseSetup } from '../../src/exercise/exercise'

export type Try = { name: string; presses: Press[]; says: string }

export type WantedExercise = ExerciseSetup & {
  id: string
  weapon: string
  damage: number
  stillMs: number
  // one answer, as the page shows it: what it is called, what is held for it, and when the first try presses it
  answer: Array<{ input: string; buttons: Button[]; at: number }>
  // the first is the one that is recorded
  tries: Try[]
}

const tapSteps = 3

const hold = (at: number, until: number, ...buttons: Button[]): Press => ({ buttons, at, until })
const tap = (at: number, ...buttons: Button[]): Press => hold(at, at + tapSteps, ...buttons)

const forever = 600

const getBack: WantedExercise = {
  id: 'recover',
  weapon: 'Sword',
  damage: 0,
  // so far out that one jump or two aren't enough, and neither is all of it at once
  start: { presses: [hold(0, 130, 'right'), tap(52, 'jump')], steps: 130 },
  stillMs: 500,
  opponent: 'stands',
  rule: 'back on the stage',
  withinSteps: 700,
  answer: [
    { input: 'jump', buttons: ['left', 'jump'], at: 8 },
    { input: 'jump', buttons: ['left', 'jump'], at: 36 },
    { input: 'rec', buttons: ['left', 'heavy'], at: 66 },
  ],
  tries: [
    {
      name: 'jump, jump, Rec',
      presses: [hold(0, 110, 'left'), tap(8, 'jump'), tap(36, 'jump'), tap(66, 'heavy')],
      says: 'Back',
    },
    { name: 'only holds left', presses: [hold(0, forever, 'left')], says: 'Fell with a jump left' },
    {
      name: 'all at once',
      presses: [hold(0, forever, 'left'), tap(0, 'jump'), tap(5, 'jump'), tap(10, 'heavy')],
      says: 'Fell with a jump left',
    },
    {
      name: 'jumps without steering',
      presses: [tap(0, 'jump'), tap(20, 'jump'), tap(40, 'up', 'heavy')],
      says: 'Fell',
    },
    {
      name: 'two jumps, no Rec',
      presses: [hold(0, forever, 'left'), tap(30, 'jump'), tap(48, 'jump')],
      says: 'Fell without using Rec',
    },
  ],
}

const punishTheSig: WantedExercise = {
  id: 'punish',
  weapon: 'Sword',
  damage: 0,
  start: { presses: [hold(0, 20, 'left')], steps: 60 },
  stillMs: 0,
  opponent: 'dSig out of reach',
  rule: 'hit during their signature',
  withinSteps: 260,
  answer: [
    { input: 'dash', buttons: ['right', 'dodge'], at: 43 },
    { input: 'slight', buttons: ['right', 'light'], at: 56 },
  ],
  tries: [
    {
      name: 'dashes in 12 steps after it starts, sLight',
      presses: [hold(42, 59, 'right'), tap(43, 'dodge'), tap(56, 'light')],
      says: 'Punished',
    },
    {
      name: 'dashes in when nothing has come yet',
      presses: [hold(8, 40, 'right'), tap(9, 'dodge'), tap(24, 'light')],
      says: "Too early. Their dSig wasn't out yet",
    },
    {
      name: 'waits until it is over',
      presses: [hold(90, 110, 'right'), tap(100, 'light')],
      says: '40 frames late. They could move again',
    },
    { name: 'walks into it', presses: [hold(0, 30, 'right')], says: 'Got hit' },
    {
      name: 'dashes in and stands there',
      presses: [hold(42, 59, 'right'), tap(43, 'dodge')],
      says: 'No hit',
    },
  ],
}

const dLight = tap(0, 'down', 'light')

const catchTheDodge: WantedExercise = {
  id: 'dodge-read',
  weapon: 'Sword',
  damage: 0,
  start: { presses: [], steps: 24 },
  stillMs: 0,
  opponent: 'dodges away',
  rule: 'hit after their dodge',
  withinSteps: 1500,
  answer: [
    { input: 'dlight', buttons: ['down', 'light'], at: 0 },
    { input: 'jump', buttons: ['right', 'jump'], at: 46 },
    { input: 'sair', buttons: ['right', 'light'], at: 52 },
  ],
  tries: [
    {
      name: 'jumps after them, sAir',
      presses: [dLight, hold(30, 72, 'right'), tap(46, 'jump'), tap(52, 'light')],
      says: 'Caught, 20 frames after the dodge',
    },
    {
      name: 'sAir into the dodge',
      presses: [dLight, hold(24, 60, 'right'), tap(34, 'jump'), tap(38, 'light')],
      says: 'Hit into the dodge',
    },
    { name: 'nothing after the dLight', presses: [dLight], says: 'Too late. They landed' },
    { name: 'dLight from too far', presses: [hold(0, 20, 'left'), tap(22, 'down', 'light')], says: 'dLight missed' },
  ],
}

export const WANTED = [getBack, punishTheSig, catchTheDodge]
