// what a stun bar is made of: how long they were held, and how long they weren't
export type StunRun = { isFree: boolean; steps: number }

export function stunRunsOf(stun: boolean[]): StunRun[] {
  const runs: StunRun[] = []

  for (const isStunned of stun) {
    const last = runs.at(-1)

    if (last?.isFree === !isStunned) {
      last.steps++
    } else {
      runs.push({ isFree: !isStunned, steps: 1 })
    }
  }

  return runs
}

// a dodge protects from its second frame on, so one or two free frames are none to dodge in
const framesToDodge = 3

export function freeText(steps: number): string {
  const free = `free for ${steps} ${steps === 1 ? 'frame' : 'frames'}`

  return steps < framesToDodge ? `${free}, too short to dodge` : free
}
