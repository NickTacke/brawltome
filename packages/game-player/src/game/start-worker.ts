// the build puts the worker's code in the package itself (tsdown.config.ts), so a site needs no setup for it
export function startWorker(): Worker {
  return new Worker(new URL('./game-worker.ts', import.meta.url), { type: 'module' })
}
