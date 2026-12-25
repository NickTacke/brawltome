import type { AboutGame, AboutPlayer } from './about-game'
import { readAbout } from './about-game'
import type { Button } from './buttons'
import { bitsOf } from './buttons'
import { countLoaded } from './count-loaded'
import type { GameFiles } from './game-files'
import { GAME_FILES } from './game-files'
import { readLook } from './look'
import { startModule } from './module'
import type { Moment, Slot } from './moment'
import { momentOf } from './moment'
import { readSavedMemory } from './saved-memory'

export type PlayerStart = { weapon?: string; damage?: number }
export type Start = Partial<Record<Slot, PlayerStart>>
export type HoldOptions = {
  // the game's "Prioritize neutral over side": up, side and light is a neutral light. on unless said otherwise
  isNeutralFirst?: boolean
}

export type OpenOptions = {
  // how much of the files is in, in whole percents. only for files that come in pieces, as those of an address do
  onLoaded?: (percent: number) => void
}

export type Game = {
  about: AboutGame
  // back to the saved moment, with both players standing there. the same buttons after it always play out the same
  reset: (start?: Start) => Moment
  // between steps, such as to a player who respawned, which leaves them with neither
  give: (slot: Slot, what: PlayerStart) => void
  // held until told otherwise
  hold: (slot: Slot, buttons: Iterable<Button>, options?: HoldOptions) => void
  // one step on, which is 16 ms of the game. throws a GameStopped: `over` after the match's end, which a reset starts
  // again, or `crashed`
  step: () => Moment
  // for a game that crashed, which no reset helps. it still needs a reset after
  restart: () => Promise<void>
  // gives its memory back
  close: () => void
}

function weaponOf(player: AboutPlayer, wanted: string): string {
  if (!(wanted in player.weapons)) {
    throw new Error(`${player.name} has no ${wanted} here, only ${Object.keys(player.weapons).join(' and ')}`)
  }

  return wanted
}

export async function openGame(files: GameFiles, { onLoaded }: OpenOptions = {}): Promise<Game> {
  const about = files.read(GAME_FILES.about).then((file) => readAbout(JSON.parse(new TextDecoder().decode(file))))
  // the code compiles while the much bigger memory is still coming in
  const code = files.read(GAME_FILES.module).then((file) => WebAssembly.compile(file))
  const parts = Promise.all([code, files.read(GAME_FILES.save, onLoaded && countLoaded(onLoaded))])

  // nobody waits for them any more when the first one fails
  parts.catch(() => undefined)

  // files of another kind say so here, whatever else is wrong with them
  const known = await about
  const [compiled, save] = await parts
  const module = await startModule(compiled, readSavedMemory(save))

  const step = () => momentOf(readLook(module.step()))

  const playerOf = (slot: Slot): AboutPlayer => {
    const player = known.players.find((one) => one.slot === slot)

    if (!player) {
      throw new Error(`the game has no player ${slot}`)
    }

    return player
  }

  const startPlayer = (player: AboutPlayer, { weapon, damage = 0 }: PlayerStart) => {
    if (weapon !== undefined && weaponOf(player, weapon) !== player.weapon) {
      module.setWeapon(player.slot, weapon)
    }

    if (damage > 0) {
      module.setDamage(player.slot, damage)
    }
  }

  return {
    about: known,
    reset: (start = {}) => {
      module.restore()

      for (const player of known.players) {
        startPlayer(player, start[player.slot] ?? {})
      }

      return step()
    },
    give: (slot, { weapon, damage }) => {
      if (weapon !== undefined) {
        module.setWeapon(slot, weaponOf(playerOf(slot), weapon))
      }

      if (damage !== undefined) {
        module.setDamage(slot, damage)
      }
    },
    hold: (slot, buttons, { isNeutralFirst = true } = {}) => module.hold(slot, bitsOf(buttons, isNeutralFirst)),
    step,
    restart: module.restart,
    close: module.close,
  }
}
