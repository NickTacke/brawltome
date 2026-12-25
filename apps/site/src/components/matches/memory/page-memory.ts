// what one part of the page keeps of itself, by name: the pages opened in a list, which of its runs are unfolded
export type PartMemory = Map<string, unknown>

// a visitor goes back a few steps, not a whole evening
const mostKept = 20

const memories = new Map<string, PartMemory>()

function memoryKey(step: string, part: string): string {
  return `${step} ${part}`
}

export function memoryOf(step: string | null, part: string): PartMemory {
  const known = step === null ? undefined : memories.get(memoryKey(step, part))

  return known ?? new Map()
}

// a step is one place in the browser's history. a page loaded anew has forgotten them all
export function remember(step: string, part: string, memory: PartMemory): void {
  const key = memoryKey(step, part)

  memories.delete(key)
  memories.set(key, memory)

  const [oldest] = memories.keys()

  if (memories.size > mostKept && oldest !== undefined) {
    memories.delete(oldest)
  }
}
