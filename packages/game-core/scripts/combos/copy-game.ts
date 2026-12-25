// everything of a game's address but its combos, which stays the same
import { cp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const copied = ['game.json', 'game.wasm.br', 'save.bin.br', 'art', join('combos', 'standing.json')]

// over what is there, as a copy that was cut off looks no different from a whole one
export async function copyGame(from: string, to: string): Promise<void> {
  await mkdir(join(to, 'combos'), { recursive: true })

  for (const name of copied) {
    await cp(join(from, name), join(to, name), { recursive: true })
  }
}
