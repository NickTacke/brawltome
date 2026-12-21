import sizes from './assets/stills/stills.json'

export type Still = { name: string; path: string; width: number; height: number }

// a readme names a still by its full address, so npm and GitHub show it too; here it loads from this host
const stillAddress = /^https:\/\/api\.brawltome\.app\/docs\/stills\/([a-z-]+)\.webp$/

export const stills: Still[] = Object.entries(sizes).map(([name, size]) => ({
  name,
  path: `/docs/stills/${name}.webp`,
  ...size,
}))

export function stillAt(address: string): Still {
  const name = stillAddress.exec(address)?.[1]
  const still = stills.find((candidate) => candidate.name === name)

  if (!still) {
    throw new Error(`render the docs: there is no still for the picture ${address}; see assets/stills/stills.json`)
  }

  return still
}
