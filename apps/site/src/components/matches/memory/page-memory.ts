// what one part of the page keeps of itself, by name: the pages opened in a list, which of its runs are unfolded
export type PartMemory = Map<string, unknown>

// a visitor goes back a few steps, not a whole evening. a search takes one for each pause in the typing
const mostSteps = 50

// the parts of the page at each step
const steps = new Map<string, Map<string, PartMemory>>()

export function memoryOf(step: string | null, part: string): PartMemory {
  const known = step === null ? undefined : steps.get(step)?.get(part)

  return known ?? new Map()
}

// a step is one place in the browser's history. a page loaded anew has forgotten them all
export function remember(step: string, part: string, memory: PartMemory): void {
  const parts = steps.get(step) ?? new Map<string, PartMemory>()

  parts.set(part, memory)
  steps.delete(step)
  steps.set(step, parts)

  const [oldest] = steps.keys()

  if (steps.size > mostSteps && oldest !== undefined) {
    steps.delete(oldest)
  }
}

export function forgetSteps(): void {
  steps.clear()
}
