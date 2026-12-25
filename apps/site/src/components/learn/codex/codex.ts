// the strings the page knows, each with how it is known: played in the game, or counted in matches
import { inputName } from '@brawltome/game-player'
import { z } from 'zod'

const entrySchema = z.object({
  id: z.string(),
  // as the site names it, `Gauntlets` and not the game's `Fists`
  weapon: z.string(),
  inputs: z.array(z.string()).min(2),
  damage: z.number(),
  // how often it landed in the counted matches, how often of those they had no time to dodge, and by how many players
  landed: z.number(),
  noTime: z.number(),
  players: z.number(),
  // whether the game's files have it as a combo
  isPlayable: z.boolean(),
  // the matches only tell that its two hits came after each other, not what was pressed between them
  isPairOnly: z.boolean().optional(),
})

const weaponSchema = z.object({
  weapon: z.string(),
  matches: z.number(),
  followUps: z.number(),
  noTime: z.number(),
})

export const codexSchema = z.object({
  matches: z.number(),
  weapons: z.array(weaponSchema),
  entries: z.array(entrySchema),
})

export type CodexWeapon = z.infer<typeof weaponSchema>
// the damages it is true at come from the game's own list of combos
export type CodexEntry = z.infer<typeof entrySchema> & { trueAt: number[] }
export type Codex = { matches: number; weapons: CodexWeapon[]; entries: CodexEntry[] }

export const entryName = ({ inputs }: Pick<CodexEntry, 'inputs'>) => inputs.map(inputName).join(' > ')

// the first and the last hit of it, which is what matches are counted by
export const pairOf = ({ inputs }: Pick<CodexEntry, 'inputs'>): [string, string] => [
  inputs[0] ?? '',
  inputs.at(-1) ?? '',
]

// less than one in ten without time to dodge. what lies between that and true isn't on the page
export const canBeDodged = ({ isPlayable, landed, noTime }: CodexEntry) => !isPlayable && noTime * 10 < landed
