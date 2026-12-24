import type { ArtFetch } from './art-options'

export async function imageAt(url: string, get: ArtFetch, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await get(url, { signal })

  if (!response.ok) {
    throw new Error(`load stage art ${url}: HTTP ${response.status}`)
  }

  const image = await createImageBitmap(await response.blob())

  if (signal.aborted) {
    image.close()
  }

  signal.throwIfAborted()

  return image
}
