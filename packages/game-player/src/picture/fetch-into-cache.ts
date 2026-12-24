// puts files in the browser's cache, so they are at hand when something first needs them. one after another, as the
// game itself may still be loading
export async function fetchIntoCache(urls: string[], signal: AbortSignal): Promise<void> {
  for (const url of urls) {
    const response = await fetch(url, { signal, priority: 'low' })

    if (!response.ok) {
      throw new Error(`load ${url}: ${response.status}`)
    }

    await response.arrayBuffer()
  }
}
