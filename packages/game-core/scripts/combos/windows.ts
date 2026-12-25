// the steps each press may fall on, worked out from the timings that hold against everyone. steps count from the
// opener's last hit
export type Window = {
  // when the presses between the opener and this one came
  after: number[]
  first: number
  last: number
}

// for each press after the opener, its windows after every timing of the presses before it. mostly that is one, but the
// game keeps an early chase dodge for so long that it also has one before the press comes out at once
export type Windows = Window[][]

const isAfter = (timing: number[], before: number[]) => before.every((step, index) => timing[index] === step)

type Stretch = Pick<Window, 'first' | 'last'>

function stretchesOf(steps: number[]): Stretch[] {
  const stretches: Stretch[] = []

  for (const step of [...new Set(steps)].sort((one, other) => one - other)) {
    const before = stretches.at(-1)

    if (before?.last === step - 1) {
      before.last = step
    } else {
      stretches.push({ first: step, last: step })
    }
  }

  return stretches
}

export function stepsIn({ first, last }: Stretch): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index)
}

// the timings have a step for each press after the opener
export function windowsOf(timings: number[][]): Windows {
  const presses = timings[0].length
  const windows: Windows = []
  let befores: number[][] = [[]]

  for (let press = 0; press < presses; press++) {
    const own = befores.flatMap((after): Window[] => {
      const steps = timings.filter((timing) => isAfter(timing, after)).map((timing) => timing[press])

      return stretchesOf(steps).map((stretch) => ({ after, ...stretch }))
    })

    windows.push(own)
    befores = own.flatMap((window) => stepsIn(window).map((step) => [...window.after, step]))
  }

  return windows
}

const isIn = (step: number, { first, last }: Stretch) => step >= first && step <= last

// the window this step falls in, with the presses before it on these steps
export function windowOf(windows: Windows, before: number[], step: number): Window | undefined {
  return windows[before.length]?.find((window) => isAfter(window.after, before) && isIn(step, window))
}

export function isInWindows(windows: Windows, timing: number[]): boolean {
  return timing.every((step, index) => windowOf(windows, timing.slice(0, index), step) !== undefined)
}

// how many steps the hardest press leaves, with the others on the timing's own steps
export function tightestOf(windows: Windows, timing: number[]): number {
  const widths = timing.map((step, index) => {
    const window = windowOf(windows, timing.slice(0, index), step)

    return window ? stepsIn(window).length : 0
  })

  return Math.min(...widths)
}
