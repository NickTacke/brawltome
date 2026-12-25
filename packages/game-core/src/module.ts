// the game itself, as WebAssembly, going on from its saved memory
import { GameStopped } from './game-stopped'
import type { SavedMemory } from './saved-memory'
import { PAGE_BYTES, restoreMemory, saveMemory } from './saved-memory'

type GameExports = {
  memory: WebAssembly.Memory
  malloc: (size: number) => number
  // makes a saved memory ready to go on
  room_open: () => void
  room_hold: (slot: number, buttons: number) => number
  room_step: (steps: number) => number
  room_damage: (slot: number, damage: number) => number
  room_weapon: (slot: number, name: number) => number
  room_look: () => number
  room_text: () => number
}

export type StartedModule = {
  // back to the saved moment
  restore: () => void
  // the same after a crash, which leaves the module itself in no state to go on
  restart: () => Promise<void>
  hold: (slot: number, buttons: number) => void
  setDamage: (slot: number, damage: number) => void
  setWeapon: (slot: number, weapon: string) => void
  // what the game wrote about the step
  step: () => string
  close: () => void
}

const functionNames = [
  'malloc',
  'room_open',
  'room_hold',
  'room_step',
  'room_damage',
  'room_weapon',
  'room_look',
  'room_text',
]

// what it grows by at a time
const growBytes = 64 * 1_048_576
const noSuchFile = -44
const matchOverText = 'no steps for'

function isGame(exports: WebAssembly.Exports): exports is WebAssembly.Exports & GameExports {
  return exports.memory instanceof WebAssembly.Memory && functionNames.every((name) => name in exports)
}

function grow(memory: WebAssembly.Memory, wantedBytes: number): number {
  try {
    memory.grow(Math.ceil(((wantedBytes >>> 0) + growBytes - memory.buffer.byteLength) / PAGE_BYTES))

    return 1
  } catch {
    return 0
  }
}

function writeClock(memory: WebAssembly.Memory, address: number): number {
  const nanoseconds = BigInt(Math.round(performance.now() * 1e6))

  new DataView(memory.buffer).setBigUint64(address >>> 0, nanoseconds, true)

  return 0
}

function importsFor(module: WebAssembly.Module, memory: () => WebAssembly.Memory): WebAssembly.Imports {
  const known: Record<string, WebAssembly.ImportValue> = {
    emscripten_resize_heap: (wantedBytes: number) => grow(memory(), wantedBytes),
    clock_time_get: (_clock: number, _precision: bigint, address: number) => writeClock(memory(), address),
    // it looks for files it does without
    __syscall_openat: () => noSuchFile,
    __syscall_stat64: () => noSuchFile,
  }

  const imports: WebAssembly.Imports = {}

  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    const missing = () => {
      throw new Error(`the game asked for ${name}`)
    }

    imports[from] = { ...imports[from], [name]: known[name] ?? missing }
  }

  return imports
}

async function instantiate(module: WebAssembly.Module, saved: SavedMemory): Promise<GameExports> {
  // the module needs its imports first, and they need its memory
  const host: { memory?: WebAssembly.Memory } = {}

  const memory = () => {
    if (!host.memory) {
      throw new Error('the game used its memory before it had any')
    }

    return host.memory
  }

  const { exports } = await WebAssembly.instantiate(module, importsFor(module, memory))

  if (!isGame(exports)) {
    throw new Error('this is not the module of a game')
  }

  const missingPages = saved.pages - exports.memory.buffer.byteLength / PAGE_BYTES

  host.memory = exports.memory
  exports.memory.grow(Math.max(missingPages, 0))
  restoreMemory(exports.memory, saved)

  return exports
}

function textAt(game: GameExports, address: number): string {
  const memory = new Uint8Array(game.memory.buffer)
  const start = address >>> 0

  return new TextDecoder().decode(memory.subarray(start, memory.indexOf(0, start)))
}

// what the game says went wrong
function throwIfFailed(game: GameExports, result: number): void {
  if (result !== 0) {
    throw new Error(textAt(game, game.room_text()))
  }
}

// the game takes no more steps once its match is over. whatever else it stops with is a crash
function isMatchOver(game: GameExports): boolean {
  const why = textAt(game, game.room_text())

  if (!why.startsWith(matchOverText)) {
    throw new Error(why)
  }

  return true
}

export async function startModule(module: WebAssembly.Module, saved: SavedMemory): Promise<StartedModule> {
  const held = new Map<number, number>()
  const first = await instantiate(module, saved)
  let current: GameExports | GameStopped = first

  first.room_open()

  // opening takes longer than putting back what it left
  let opened: SavedMemory | undefined = saveMemory(first.memory)

  // whatever goes wrong inside the game leaves it halfway through something, so nothing is asked of it after
  const inGame = <Value>(ask: (game: GameExports) => Value): Value => {
    if (current instanceof GameStopped) {
      throw current
    }

    try {
      return ask(current)
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error)

      // without the error itself, which would keep the whole memory of the crashed game
      current = new GameStopped('crashed', `the game crashed: ${why}`)
      throw current
    }
  }

  const whenOpen = (): SavedMemory => {
    if (!opened) {
      throw new GameStopped('closed', 'the game was closed')
    }

    return opened
  }

  return {
    restore: () => {
      inGame(({ memory }) => restoreMemory(memory, whenOpen()))
      held.clear()
    },
    restart: async () => {
      const saved = whenOpen()

      // the old one goes first, as a computer may not have the memory for two
      current = new GameStopped('crashed', 'the game has yet to start again')

      const next = await instantiate(module, saved)

      // it may have been closed meanwhile
      whenOpen()
      current = next
      held.clear()
    },
    // the game is told of a change only, as it is by a real player's keys
    hold: (slot, buttons) => {
      if (held.get(slot) !== buttons) {
        inGame((game) => game.room_hold(slot, buttons))
        held.set(slot, buttons)
      }
    },
    setDamage: (slot, damage) => {
      inGame((game) => throwIfFailed(game, game.room_damage(slot, damage)))
    },
    setWeapon: (slot, weapon) => {
      const name = new TextEncoder().encode(`${weapon}\0`)

      inGame((game) => {
        const address = game.malloc(name.length) >>> 0

        new Uint8Array(game.memory.buffer).set(name, address)
        throwIfFailed(game, game.room_weapon(slot, address))
      })
    },
    step: () => {
      const isOver = inGame((game) => game.room_step(1) !== 0 && isMatchOver(game))

      if (isOver) {
        throw new GameStopped('over', 'the match is over')
      }

      return inGame((game) => textAt(game, game.room_look()))
    },
    close: () => {
      opened = undefined
      current = new GameStopped('closed', 'the game was closed')
    },
  }
}
