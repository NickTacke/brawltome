import { brawlhallaIdSchema } from './player-reference'
import { int32, positiveInt32, utcDateTime } from './scalars'
import { z } from './zod'

// none of the objects below is strict: within v1 fields are only ever added, and generated clients must accept them
export const desktopVersionHeader = 'x-desktop-version'

// 0.2.0 or 0.2.0-beta.1
export const desktopVersionSchema = z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}(-[0-9A-Za-z.-]{1,20})?$/)

const maxLobbyPlayers = 4

export const desktopUpdateRequiredSchema = z
  .object({ minimumVersion: desktopVersionSchema })
  .meta({ id: 'DesktopUpdateRequired' })

const desktopStandingSchema = z.object({
  rating: int32,
  peakRating: int32,
  tier: z.string().min(1).nullable(),
  wins: int32,
  games: int32,
})

// not registered as a component: zod-to-openapi turns a nullable use of a registered schema into a nullable
// component, and Progenitor then generates a newtype instead of Option<T>
const nullableStanding = desktopStandingSchema.nullable()

export const desktopLobbyInputSchema = z
  .object({
    matchType: z.enum(['1v1', '2v2']),
    players: z
      .array(z.object({ brawlhallaId: brawlhallaIdSchema, team: int32 }))
      .min(1)
      .max(maxLobbyPlayers),
  })
  .refine(
    (lobby) => new Set(lobby.players.map((player) => player.brawlhallaId)).size === lobby.players.length,
    'a player can only appear once in a lobby',
  )
  .meta({ id: 'DesktopLobbyInput' })

const desktopLobbyPlayerSchema = z
  .object({
    brawlhallaId: brawlhallaIdSchema,
    name: z.string().nullable(),
    known: z.boolean(),
    oneVsOne: nullableStanding,
    region: z.string().nullable(),
    regionRank: int32.min(1).nullable(),
    refreshedAt: utcDateTime.nullable(),
    // a refresh of this player was queued, so the app may send the same lobby once more for newer numbers
    isRefreshing: z.boolean(),
  })
  .meta({ id: 'DesktopLobbyPlayer' })

const desktopLobbyCardSchema = z
  .object({
    team: int32,
    players: z.array(desktopLobbyPlayerSchema).min(1),
    teamStanding: nullableStanding,
  })
  .meta({ id: 'DesktopLobbyCard' })

export const desktopLobbySchema = z.object({ cards: z.array(desktopLobbyCardSchema) }).meta({ id: 'DesktopLobby' })

// who holds a Valhallan spot right now, by brawlhalla id: the game's memory stops at Diamond
export const desktopValhallansSchema = z
  .object({
    oneVsOne: z.array(brawlhallaIdSchema),
    fixedTwoVsTwoTeams: z.array(z.object({ brawlhallaIdOne: brawlhallaIdSchema, brawlhallaIdTwo: brawlhallaIdSchema })),
    soloTwoVsTwo: z.array(brawlhallaIdSchema),
  })
  .meta({ id: 'DesktopValhallans' })

// a longer name is cut by the server, so a pc with a long name isn't refused
export const desktopLinkInputSchema = z.object({ deviceName: z.string().max(200) }).meta({ id: 'DesktopLinkInput' })

export const desktopLinkStartSchema = z
  .object({
    // neither has its format here, since installed apps would refuse a longer one
    // the app keeps this one to itself and asks for its token with it
    deviceSecret: z.string(),
    // shown in the app and on the approve page, so the player can compare them
    userCode: z.string(),
    approveUrl: z.url(),
    intervalSeconds: positiveInt32,
    expiresInSeconds: positiveInt32,
  })
  .meta({ id: 'DesktopLinkStart' })

export const desktopLinkTokenInputSchema = z
  .object({ deviceSecret: z.string().min(1).max(100) })
  .meta({ id: 'DesktopLinkTokenInput' })

const desktopAccountSchema = z.object({ name: z.string() })

export const desktopLinkPollSchema = z
  .object({
    // waiting, approved, denied or expired. a string and not an enum, since installed apps fail on an unknown value
    status: z.string(),
    // both only once, with the first approved answer
    token: z.string().nullable(),
    account: desktopAccountSchema.nullable(),
  })
  .meta({ id: 'DesktopLinkPoll' })

export const desktopSessionSchema = z
  .object({ account: desktopAccountSchema, canUpload: z.boolean() })
  .meta({ id: 'DesktopSession' })

// the file itself is the body. a query's numbers come as text
export const desktopReplayQuerySchema = z.object({
  fileName: z
    .string()
    .min(1)
    .max(255)
    .refine((name) => !name.includes('\0'), 'a file name has no null character'),
  // when the file was last changed on the player's pc, in ms since 1970, which says when the match was played
  lastModifiedMs: z.coerce.number<string>().optional(),
})

export const desktopReplaySchema = z
  .object({
    // null for a file that was refused right away
    uploadId: z.string().nullable(),
    // waiting, parsing, done or rejected. a string like the rejection below, since installed apps fail on an unknown value
    status: z.string(),
    matchId: z.string().nullable(),
    // why it was refused, one of `replayUploadRejectionSchema`
    rejection: z.string().nullable(),
    // refused for now only: the app keeps the file and tries it again later
    canSendAgain: z.boolean(),
  })
  .meta({ id: 'DesktopReplay' })

export type DesktopReplayContract = z.infer<typeof desktopReplaySchema>
export type DesktopLinkInputContract = z.infer<typeof desktopLinkInputSchema>
export type DesktopLinkStartContract = z.infer<typeof desktopLinkStartSchema>
export type DesktopLinkPollContract = z.infer<typeof desktopLinkPollSchema>
export type DesktopSessionContract = z.infer<typeof desktopSessionSchema>
export type DesktopValhallansContract = z.infer<typeof desktopValhallansSchema>
export type DesktopLobbyInputContract = z.infer<typeof desktopLobbyInputSchema>
export type DesktopLobbyContract = z.infer<typeof desktopLobbySchema>
export type DesktopStandingContract = z.infer<typeof desktopStandingSchema>

export function parseDesktopLobbyOutput(value: unknown): DesktopLobbyContract {
  return desktopLobbySchema.parse(value)
}
