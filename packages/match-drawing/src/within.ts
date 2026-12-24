// within resolves once the work has ended, however it did, and at the latest after the wait or on the abort
export function within(work: Promise<unknown>, waitMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs)

    const finish = () => {
      clearTimeout(timer)
      resolve()
    }

    signal.addEventListener('abort', finish, { once: true })
    void work.then(finish, finish)
  })
}
