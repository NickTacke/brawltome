// numbers that look random and are always the same for the same step, so a match draws alike each time. no Node APIs

// randomOf is a number from 0 up to 1 for a whole number
export function randomOf(seed: number): number {
  const spread = Math.imul(seed ^ (seed >>> 15), 0x9e3779b1)
  const mixed = Math.imul(spread ^ (spread >>> 13), 0x85ebca6b)

  return ((mixed ^ (mixed >>> 16)) >>> 0) / 2 ** 32
}

// randomsFrom gives one such number after another, each seed its own row of them
export function randomsFrom(seed: number): () => number {
  let next = Math.floor(randomOf(seed) * 2 ** 31)

  return () => {
    next += 1

    return randomOf(next)
  }
}
