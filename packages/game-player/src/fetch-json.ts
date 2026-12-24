export async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`load ${url}: ${response.status}`)
  }

  return response.json()
}
