// the exercises, with a try that does it and the ones that must not count. all of them were played in the game first
import type { Button, Press } from '@brawltome/game-core'
import type { ExerciseSetup } from '../../src/exercise/exercise'

// draw is from 0 to 1, for an opponent who does something else each time
export type Try = { name: string; presses: Press[]; says: string; draw?: number }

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

// runs in once the signature is there, 16 steps after it starts
const runIn = [hold(46, 58, 'right'), tap(58, 'down', 'light')]

const punishTheSig: WantedExercise = {
  id: 'punish',
  weapon: 'Sword',
  damage: 0,
  // just out of its reach, near enough that somebody who waits to see it can still run in
  start: { presses: [hold(0, 14, 'left')], steps: 60 },
  stillMs: 0,
  opponent: 'dSig out of reach',
  rule: 'hit during their signature',
  withinSteps: 260,
  answer: [
    { input: 'dlight', buttons: ['down', 'light'], at: 58 },
    { input: 'rec', buttons: ['right', 'heavy'], at: 85 },
  ],
  tries: [
    { name: 'runs in, dLight, Rec', presses: [...runIn, hold(85, 118, 'right', 'heavy')], says: 'Punished for 25' },
    {
      name: 'runs in, dLight, jump, sAir',
      presses: [...runIn, hold(85, 118, 'right'), tap(85, 'jump'), tap(87, 'light')],
      says: 'Punished for 23',
    },
    {
      name: 'runs in, sLight',
      presses: [hold(46, 61, 'right'), tap(58, 'light')],
      says: 'Only 14. dLight, then Rec does 25',
    },
    { name: 'runs in, only dLight', presses: runIn, says: 'Only 7. dLight, then Rec does 25' },
    {
      name: 'goes in when nothing has come yet',
      presses: [hold(4, 24, 'right'), tap(14, 'down', 'light')],
      says: "Too early. Their dSig wasn't out yet",
    },
    {
      name: 'waits until it is over',
      presses: [hold(80, 100, 'right'), tap(92, 'right', 'light')],
      says: '27 frames late. They could move again',
    },
    { name: 'walks into it', presses: [hold(0, 30, 'right')], says: 'Got hit' },
    { name: 'runs in and stands there', presses: [hold(46, 58, 'right')], says: 'No hit' },
  ],
}

const sLight = tap(0, 'right', 'light')

// nothing is true after a sLight, so they get to dodge every time
const catchTheDodge: WantedExercise = {
  id: 'dodge-read',
  weapon: 'Sword',
  damage: 0,
  // so far to the left that a dodge away still ends on the stage
  start: {
    presses: [
      { ...hold(0, 24, 'left'), slot: 1 },
      { ...hold(0, 24, 'left'), slot: 2 },
    ],
    steps: 60,
  },
  stillMs: 0,
  opponent: 'dodges away',
  rule: 'hit after their dodge',
  withinSteps: 1500,
  answer: [
    { input: 'slight', buttons: ['right', 'light'], at: 0 },
    { input: 'dlight', buttons: ['down', 'light'], at: 52 },
  ],
  tries: [
    {
      name: 'runs after them, dLight',
      presses: [sLight, hold(30, 52, 'right'), tap(52, 'down', 'light')],
      says: 'Caught, 19 frames after the dodge',
    },
    {
      name: 'nLight straight away, into the dodge',
      presses: [sLight, hold(30, 38, 'right'), tap(40, 'light')],
      says: 'Hit into the dodge',
    },
    {
      name: 'runs after them, throws the sword',
      presses: [sLight, hold(30, 55, 'right'), tap(52, 'throw')],
      says: 'Caught, 26 frames after the dodge',
    },
    { name: 'nothing after the sLight', presses: [sLight], says: 'Too late. They could move again' },
    { name: 'sLight the other way', presses: [tap(0, 'left', 'light')], says: 'sLight missed' },
  ],
}

// where they go is drawn anew each try, so the same press doesn't catch them twice
const catchAnyDodge: WantedExercise = {
  ...catchTheDodge,
  id: 'dodge-read-any',
  opponent: 'dodges any way',
  // what comes next is theirs to say
  answer: catchTheDodge.answer.slice(0, 1),
  tries: [
    { ...catchTheDodge.tries[0], name: 'away, runs after them, dLight', draw: 0.2 },
    {
      name: 'on the spot, waits, nLight',
      presses: [sLight, tap(60, 'light')],
      says: 'Caught, 24 frames after the dodge',
      draw: 0,
    },
    {
      name: 'over to the other side, nLight',
      presses: [sLight, tap(51, 'light')],
      says: 'Caught, 15 frames after the dodge',
      draw: 0.4,
    },
    {
      name: 'up, jump, sAir',
      presses: [sLight, tap(54, 'jump'), tap(60, 'right', 'light')],
      says: 'Caught, 30 frames after the dodge',
      draw: 0.5,
    },
    {
      name: 'up and away, jumps after them, sAir',
      presses: [sLight, hold(30, 66, 'right'), tap(48, 'jump'), tap(54, 'light')],
      says: 'Caught, 24 frames after the dodge',
      draw: 0.7,
    },
    {
      name: 'up and over, jump, Rec',
      presses: [sLight, tap(51, 'jump'), tap(57, 'heavy')],
      says: 'Caught, 26 frames after the dodge',
      draw: 0.99,
    },
    { ...catchTheDodge.tries[0], name: 'runs after them, and they went up', says: 'Hit into the dodge', draw: 0.5 },
  ],
}

export const WANTED = [getBack, punishTheSig, catchTheDodge, catchAnyDodge]
