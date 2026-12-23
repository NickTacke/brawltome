// the players' heads a manifest names, as pictures a page can show beside the canvas. a match plays without them, so one
// that isn't whole is left out instead of failing the load
import type { Rect } from '@brawltome/replay-core'
import type { AnyManifest } from './format.ts'

// a picture's address, and where it goes in diameters of the disc behind it, from the disc's top left corner
export type FacePicture = { url: string } & Rect

export type PlayerPortrait = FacePicture & { ko?: FacePicture; victory?: FacePicture }

// urlOf gives a store path's address, and throws for one outside the store
type UrlOf = (path: string) => string

// portraitsOf lists a manifest's heads by slot, none for an export made before it had them
export function portraitsOf(manifest: AnyManifest, urlOf: UrlOf): Map<string, PlayerPortrait> {
  const portraits = new Map<string, PlayerPortrait>()

  for (const [slot, portrait] of Object.entries(manifest.portraits ?? {})) {
    const idle = pictureOf(portrait, urlOf)

    if (idle) {
      const ko = pictureOf(portrait.ko, urlOf)
      const victory = pictureOf(portrait.victory, urlOf)

      portraits.set(slot, { ...idle, ...(ko ? { ko } : {}), ...(victory ? { victory } : {}) })
    }
  }

  return portraits
}

function pictureOf(value: unknown, urlOf: UrlOf): FacePicture | undefined {
  if (typeof value !== 'object' || value === null || !('asset' in value) || typeof value.asset !== 'string') {
    return undefined
  }

  const place = placeOf(value)
  const url = urlIn(value.asset, urlOf)

  return place && url !== undefined ? { url, ...place } : undefined
}

function placeOf(value: object): Rect | undefined {
  const { x, y, width, height }: Partial<Record<keyof Rect, unknown>> = value

  if (!isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height)) {
    return undefined
  }

  return width > 0 && height > 0 ? { x, y, width, height } : undefined
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function urlIn(path: string, urlOf: UrlOf): string | undefined {
  try {
    return urlOf(path)
  } catch {
    return undefined
  }
}
