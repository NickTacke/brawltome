import type { GameFiles } from './game-files'

// a game's files at an address
export function urlFiles(address: string): GameFiles {
  const base = address.endsWith('/') ? address : `${address}/`

  return {
    name: address,
    read: async (file) => {
      const response = await fetch(`${base}${file}`)

      if (!response.ok) {
        throw new Error(`load ${base}${file}: ${response.status}`)
      }

      return response.arrayBuffer()
    },
  }
}
