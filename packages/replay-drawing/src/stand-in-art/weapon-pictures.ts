// the game's own weapon badges, which a portrait holds and the level shows where a weapon lies or flies
import type { ArtFetch } from '../brawltome-art/art-options'

// a picture's address by the weapon's game name: Sword, Hammer, RocketLance and so on
export type WeaponPictureUrls = Record<string, string>

// a weapon on the level is an object of the class a__AnimationWeapon<name>; one nobody has picked up yet is a crate,
// which the game shows as a sword whatever it turns into
const weaponClass = /^a__AnimationWeapon(\w+)$/
const crateWeapon = 'Sword'

export function weaponOfObject(className: string): string | undefined {
  const name = weaponClass.exec(className)?.[1]

  return name === 'Crate' ? crateWeapon : name
}

// the badges are vector pictures, which only an image element draws in every browser
async function pictureAt(url: string, get: ArtFetch, signal: AbortSignal): Promise<HTMLImageElement> {
  const response = await get(url, { signal })

  if (!response.ok) {
    throw new Error(`load weapon picture ${url}: HTTP ${response.status}`)
  }

  const address = URL.createObjectURL(await response.blob())
  const image = new Image()

  try {
    image.src = address
    await image.decode()
  } finally {
    URL.revokeObjectURL(address)
  }

  signal.throwIfAborted()

  return image
}

// loadWeaponPictures fills the map as each picture arrives and tells onLoaded; one that fails is left out
export function loadWeaponPictures(
  urls: WeaponPictureUrls,
  into: Map<string, CanvasImageSource>,
  options: { get: ArtFetch; signal: AbortSignal; onLoaded: () => void },
): Promise<unknown> {
  const loads = Object.entries(urls).map(async ([weapon, url]) => {
    const image = await pictureAt(url, options.get, options.signal).catch(() => undefined)

    if (image) {
      into.set(weapon, image)
      options.onLoaded()
    }
  })

  return Promise.allSettled(loads)
}
