// how the last tries at each exercise and combo went. they are kept in this browser and nowhere else
import { z } from 'zod'

const keptTries = 10
const storageKey = 'brawltome.learn.tries'

const triesSchema = z.object({
  // what was played last
  last: z.string().nullable(),
  // whether each try did it, from the oldest to the newest
  tries: z.record(z.string(), z.array(z.boolean())),
})

export type Tries = z.infer<typeof triesSchema>

export const noTries: Tries = { last: null, tries: {} }

export function withTry({ tries }: Tries, id: string, isDone: boolean): Tries {
  return { last: id, tries: { ...tries, [id]: [...(tries[id] ?? []), isDone].slice(-keptTries) } }
}

export const triesOf = ({ tries }: Tries, id: string): boolean[] => tries[id] ?? []

// `7 of 10`, or empty before the first
export function triesText(tries: boolean[]): string {
  return tries.length > 0 ? `${tries.filter(Boolean).length} of ${tries.length}` : ''
}

export const triesKept = keptTries

type Kept = Pick<Storage, 'getItem' | 'setItem'>

function read(storage: () => Kept): Tries {
  try {
    const kept = storage().getItem(storageKey)

    return kept ? triesSchema.parse(JSON.parse(kept)) : noTries
  } catch {
    // a browser that keeps nothing, or something else under that name
    return noTries
  }
}

// one for the page, as the front and an exercise show the same tries
export function createTriesStore(storage: () => Kept) {
  const listeners = new Set<() => void>()
  let tries: Tries | undefined

  return {
    now: (): Tries => {
      tries ??= read(storage)

      return tries
    },
    add: (id: string, isDone: boolean) => {
      tries = withTry(tries ?? read(storage), id, isDone)

      try {
        storage().setItem(storageKey, JSON.stringify(tries))
      } catch {
        // they are kept for as long as the page is open
      }

      for (const listener of listeners) {
        listener()
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)

      return () => listeners.delete(listener)
    },
  }
}

export const pageTries = createTriesStore(() => localStorage)
