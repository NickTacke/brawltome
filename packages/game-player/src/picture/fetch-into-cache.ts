type FetchOptions = {
  signal: AbortSignal
  onPiece?: (url: string, piece: Uint8Array) => void
}

// puts files in the browser's cache, so they are at hand when something first needs them. one after another, as the
// game itself may still be loading
export async function fetchIntoCache(urls: string[], { signal, onPiece }: FetchOptions): Promise<void> {
  for (const url of urls) {
    const response = await fetch(url, { signal, priority: 'low' })

    if (!response.ok) {
      throw new Error(`load ${url}: ${response.status}`)
    }

    // the game's memory unpacks to 200 MB, which nobody wants to hold here
    await response.body?.pipeTo(new WritableStream({ write: (piece) => onPiece?.(url, piece) }), { signal })
  }
}
