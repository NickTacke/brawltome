// runs work on every item, at most limit at once, in the items' order. after a failure no further item is started, and
// the first failure is thrown once the ones already running have ended, so nothing goes on behind the caller's back.
// any later failure is only logged
export async function inParallel<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  const failures: unknown[] = []
  let next = 0

  async function runNext(): Promise<void> {
    while (next < items.length && failures.length === 0) {
      const item = items[next]

      next += 1

      try {
        await work(item)
      } catch (error) {
        if (failures.length > 0) {
          console.error('also failed:', error)
        }

        failures.push(error)
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runNext))

  if (failures.length > 0) {
    throw failures[0]
  }
}
