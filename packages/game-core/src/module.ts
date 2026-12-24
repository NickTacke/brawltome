// the game itself, as WebAssembly, going on from its saved memory
import { PAGE_BYTES } from './block-map'
import { GameStopped } from './game-stopped'
import type { Pack } from './pack'
import type { PackReader } from './pack-reader'
import type { FetchPiece, PagedMemory } from './paged-memory'
import { createPagedMemory } from './paged-memory'

type GameExports = {
  memory: WebAssembly.Memory
  malloc: (size: number) => number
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
  // more of the saved memory, for a game that is already on
  useRest: (rest: PackReader) => void
  hold: (slot: number, buttons: number) => void
  setDamage: (slot: number, damage: number) => void
  setWeapon: (slot: number, weapon: string) => void
  // what the game wrote about the step
  step: () => string
  close: () => void
}

const functionNames = ['malloc', 'room_hold', 'room_step', 'room_damage', 'room_weapon', 'room_look', 'room_text']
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

type Host = { memory: () => WebAssembly.Memory; miss: (address: number, length: number) => void }

function importsFor(module: WebAssembly.Module, { memory, miss }: Host): WebAssembly.Imports {
  const known: Record<string, WebAssembly.ImportValue> = {
    miss,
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

async function instantiate(module: WebAssembly.Module, packs: Pack[], fetchPiece: FetchPiece) {
  // the module needs its imports first, and they need its memory
  const host: { game?: GameExports; paged?: PagedMemory } = {}

  const memory = () => {
    if (!host.game) {
      throw new Error('the game used its memory before it had any')
    }

    return host.game.memory
  }

  const miss = (address: number, length: number) => host.paged?.miss(address, length)
  const { exports } = await WebAssembly.instantiate(module, importsFor(module, { memory, miss }))

  if (!isGame(exports)) {
    throw new Error('this is not the module of a game')
  }

  exports.memory.grow(packs[0].pages - exports.memory.buffer.byteLength / PAGE_BYTES)

  const paged = createPagedMemory(exports.memory, packs, fetchPiece)

  host.game = exports
  host.paged = paged
  paged.fill(true)

  return { game: exports, paged }
}

type Running = Awaited<ReturnType<typeof instantiate>>

function textAt({ paged }: Running, address: number): string {
  const memory = paged.bytes()
  const start = address >>> 0

  return new TextDecoder().decode(memory.subarray(start, memory.indexOf(0, start)))
}

// the game takes no more steps once its match is over. whatever else it stops with is a crash
function isMatchOver(running: Running): boolean {
  const why = textAt(running, running.game.room_text())

  if (!why.startsWith(matchOverText)) {
    throw new Error(why)
  }

  return true
}

export async function startModule(
  module: WebAssembly.Module,
  packs: Pack[],
  fetchPiece: FetchPiece,
): Promise<StartedModule> {
  const held = new Map<number, number>()
  let rest: PackReader | undefined
  let current: Running | GameStopped = await instantiate(module, packs, fetchPiece)

  // whatever goes wrong inside the game leaves it halfway through something, so nothing is asked of it after
  const inGame = <Value>(ask: (running: Running) => Value): Value => {
    if (current instanceof GameStopped) {
      throw current
    }

    try {
      return ask(current)
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error)

      current = new GameStopped('crashed', `the game crashed: ${why}`, { cause: error })
      throw current
    }
  }

  const throwIfClosed = () => {
    if (current instanceof GameStopped && current.reason === 'closed') {
      throw current
    }
  }

  return {
    restore: () => {
      inGame(({ paged }) => paged.fill(false))
      held.clear()
    },
    restart: async () => {
      throwIfClosed()

      const next = await instantiate(module, packs, fetchPiece)

      throwIfClosed()
      current = next

      if (rest) {
        next.paged.useRest(rest)
      }

      held.clear()
    },
    useRest: (reader) => {
      const isClosed = current instanceof GameStopped && current.reason === 'closed'

      rest = isClosed ? undefined : reader

      if (!(current instanceof GameStopped)) {
        current.paged.useRest(reader)
      }
    },
    // the game is told of a change only, as it is by a real player's keys
    hold: (slot, buttons) => {
      if (held.get(slot) !== buttons) {
        inGame(({ game }) => game.room_hold(slot, buttons))
        held.set(slot, buttons)
      }
    },
    setDamage: (slot, damage) => {
      inGame(({ game }) => game.room_damage(slot, damage))
    },
    setWeapon: (slot, weapon) => {
      const name = new TextEncoder().encode(`${weapon}\0`)

      inGame(({ game, paged }) => {
        const address = game.malloc(name.length) >>> 0

        paged.bytes().set(name, address)
        game.room_weapon(slot, address)
      })
    },
    step: () => {
      const isOver = inGame((running) => running.game.room_step(1) !== 0 && isMatchOver(running))

      if (isOver) {
        throw new GameStopped('over', 'the match is over')
      }

      return inGame((running) => textAt(running, running.game.room_look()))
    },
    close: () => {
      rest = undefined
      current = new GameStopped('closed', 'the game was closed')
    },
  }
}
