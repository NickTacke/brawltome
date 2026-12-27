import { MAX_REPLAYS_PER_UPLOAD } from './limits'
import { matchInsightsSchema } from './match-insights'
import { brawlhallaIdSchema } from './player-reference'
import { askedIdsSchema } from './players'
import { replayArtStates } from './replay-art'
import { z } from './zod'

// matches parsed from uploaded replays, in the shape /v1 serves them; key holders of the public api will get the same

const dateTimeSchema = z.iso.datetime({ offset: false })

export const matchIdSchema = z.uuid()

export const replayUploadRejectionSchema = z.enum([
  'too-large',
  'not-a-replay',
  'too-many-pending',
  'daily-limit',
  'not-your-match',
  'game-error',
  'unreadable',
  'never-ended',
  'patch-not-supported',
  'unknown-format',
  'worker-error',
])

// the hardest string a player landed: at least two hits before the target got away, in order, and what they did in all.
// a move is named as the match's insights name it, and its weapon is the game's own name
const matchStringSchema = z
  .object({
    damage: z.number().int().nonnegative(),
    moves: z.array(z.object({ move: z.string(), weapon: z.string() }).strict()),
  })
  .strict()

const matchPlayerSummarySchema = z
  .object({
    slot: z.number().int().min(1),
    // null for a bot, and for everyone in a replay from before patch 10.09, which only names its players
    brawlhallaId: brawlhallaIdSchema.nullable(),
    name: z.string(),
    team: z.number().int(),
    legendId: z.number().int(),
    // the legend as the game data names it, and the key the site finds its portrait by
    legendName: z.string(),
    legendKey: z.string(),
    // the skin worn in this match, by the game's id. null for a match read before we kept it. optional too: the site
    // reads answers strictly, and it may be newer than the api
    skinId: z.number().int().nullable().optional(),
    kos: z.number().int(),
    deaths: z.number().int(),
    damageDealt: z.number(),
    // null for a stock match, which the game doesn't score
    score: z.number().int().nullable(),
    // the side with the most stocks left wins a stock match, the side that scored most a timed one; a tie has two winners
    isWinner: z.boolean(),
  })
  .strict()

// a field the lists gained later is optional too: the site reads answers strictly, and it may be newer than the api
const listedPlayerSchema = matchPlayerSummarySchema
  .extend({
    // null for a player who landed none, and until it is worked out
    bestString: matchStringSchema.nullable().optional(),
  })
  .strict()

export const matchSummarySchema = z
  .object({
    id: matchIdSchema,
    patch: z.string(),
    mapName: z.string(),
    modeName: z.string(),
    isRanked: z.boolean(),
    isCustom: z.boolean(),
    queue: z.string().nullable(),
    hasTeams: z.boolean(),
    stocks: z.number().int().nullable(),
    durationMs: z.number().int().nonnegative(),
    parsedAt: dateTimeSchema,
    // when the match ended, by the time on an uploaded file; null when no upload has one that can be right
    playedAt: dateTimeSchema.nullable().optional(),
    // when another site sent it, if that seems to have been as the match ended; null when it has a playedAt, was
    // uploaded, or came in too late or along with others
    arrivedAt: dateTimeSchema.nullable().optional(),
    // the level's background from the match art, once the replay worker has drawn its map
    mapPictureUrl: z.string().url().nullable(),
    players: z.array(listedPlayerSchema),
  })
  .strict()
  .meta({ id: 'MatchSummary' })

const matchPlayerSchema = matchPlayerSummarySchema
  .extend({
    damageDealt: z.number(),
    damageTaken: z.number(),
    kos: z.number().int(),
    deaths: z.number().int(),
    suicides: z.number().int(),
    teamKos: z.number().int(),
    clashes: z.number().int(),
    dodges: z.number().int(),
    airDodges: z.number().int(),
    jumps: z.number().int(),
    airJumps: z.number().int(),
    dashes: z.number().int(),
    dashJumps: z.number().int(),
    timeInAirMs: z.number().int(),
    timeOnGroundMs: z.number().int(),
    timeOnWallMs: z.number().int(),
    weapons: z.record(z.string(), z.record(z.string(), z.number())),
  })
  .strict()

// the art the replay worker exported for a match, served by the api for art kept in one file a match and from the
// public art bucket before that. a queued or failed export keeps
// the last good manifest, so its address is there whatever the state; both addresses are null without a bucket. queued
// with no timelinePath: the timeline was deleted after nobody opened the match for a while, and its file is being read
// again, which the drawing waits for
const matchArtSchema = z
  .object({
    state: z.enum(replayArtStates),
    manifestUrl: z.string().url().nullable(),
    baseUrl: z.string().url().nullable(),
  })
  .strict()

export const matchDetailSchema = matchSummarySchema
  .extend({
    hasTeamDamage: z.boolean(),
    isReliable: z.boolean(),
    failedChecks: z.array(z.string()),
    players: z.array(matchPlayerSchema),
    replay: z.object({ available: z.boolean(), patch: z.string(), fileName: z.string() }).strict(),
    // null for a match the page isn't designed for: anything but a stock or timed match with a timeline
    insights: matchInsightsSchema.nullable(),
    art: matchArtSchema,
    // the map's own file in the art bucket, which draws the level before the match's art is there; null for a map
    // that was never drawn on this patch
    mapFileUrl: z.string().url().nullable().optional(),
    // where the site serves the match's trimmed timeline for playback; null whenever insights are
    playbackPath: z.string().nullable(),
    // where the site serves the match's full timeline in the replay api's shape; null for a match without one
    timelinePath: z.string().nullable(),
  })
  .strict()
  .meta({ id: 'MatchDetail' })

export const playerMatchesSchema = z
  .object({ matches: z.array(matchSummarySchema), nextCursor: z.string().nullable() })
  .strict()
  .meta({ id: 'PlayerMatches' })

// matches whose replays are from before patch 10.09. only their uploader's own list has them
export const olderMatchesSchema = z
  .object({ matches: z.array(matchSummarySchema), nextCursor: z.string().nullable() })
  .strict()
  .meta({ id: 'OlderMatches' })

export const recentMatchesSchema = z
  .object({ matches: z.array(matchSummarySchema), nextCursor: z.string().nullable() })
  .strict()
  .meta({ id: 'RecentMatches' })

// what a list can be narrowed to, counted from who played, so custom rooms are in it too. 1v1 is two players without
// teams, 2v2 two teams of two, and ffa any match with more than two sides
export const matchListQueues = ['1v1', '2v2', 'ffa'] as const

export const MAX_MATCHES_PER_PAGE = 50
const defaultMatchesPerPage = 20

// a cursor carries on the list it came from, so it goes with the same queue; the limit may change between pages
export const matchPageInputSchema = z.object({
  cursor: z.string().max(200).optional(),
  queue: z.enum(matchListQueues).optional(),
  limit: z.coerce.number().pipe(z.number().int().min(1).max(MAX_MATCHES_PER_PAGE)).default(defaultMatchesPerPage),
})

export const MAX_SEARCH_LENGTH = 100
export const MAX_SEARCH_WORDS = 6

// typed text as its words. postgres can't take a null character
const searchWordsSchema = z
  .string()
  .max(MAX_SEARCH_LENGTH)
  .refine((text) => !text.includes('\0'))
  .transform((text) => [...new Set(text.split(/\s+/).filter(Boolean))])
  .pipe(z.array(z.string()).max(MAX_SEARCH_WORDS))

// a match is found when each word is in a player's name, a legend's or the map's. like the queue, it goes with the
// cursor
export const matchListInputSchema = matchPageInputSchema.extend({ q: searchWordsSchema.optional() })

// everyone's matches come without the unranked ones unless asked for. it goes with the cursor too
export const recentMatchesInputSchema = matchListInputSchema.extend({ unranked: z.literal('shown').optional() })

// how a player has done in their uploaded matches, all of them, not just the page shown. a draw counts as a game
// but neither a win nor a loss
const matchRecordSchema = z
  .object({
    games: z.number().int().nonnegative(),
    wins: z.number().int().nonnegative(),
    draws: z.number().int().nonnegative(),
    // the games among them in neither count
    unranked: z.number().int().nonnegative().optional(),
    lastParsedAt: dateTimeSchema.nullable(),
    legends: z.array(
      z
        .object({
          legendId: z.number().int(),
          legendName: z.string(),
          legendKey: z.string(),
          games: z.number().int().positive(),
          wins: z.number().int().nonnegative(),
          draws: z.number().int().nonnegative(),
        })
        .strict(),
    ),
  })
  .strict()

const othersSchema = z.number().int().positive().optional()

// the visitor's linked player, every uploaded match they are in, whoever uploaded it, and every match the visitor
// uploaded, whoever played in it
export const myMatchesSchema = z
  .object({
    player: z.object({ brawlhallaId: brawlhallaIdSchema, name: z.string().nullable() }).strict().nullable(),
    // only on the first page: it covers every match, not just the page
    record: matchRecordSchema.nullable(),
    // only on the first page: how many matches the visitor uploaded that their player isn't in, which the record leaves
    // out. missing when there are none, and from an older api
    others: othersSchema,
    // only on the first page of a search: what everything it found adds up to, not just the page
    found: matchRecordSchema
      .pick({ games: true, wins: true, draws: true, unranked: true })
      .extend({ others: othersSchema })
      .optional(),
    matches: z.array(matchSummarySchema),
    nextCursor: z.string().nullable(),
  })
  .strict()
  .meta({ id: 'MyMatches' })

export const playerMatchesInputSchema = matchPageInputSchema.extend({
  brawlhallaId: z.coerce.number().pipe(brawlhallaIdSchema),
})

export const lastSkinsInputSchema = z.object({ ids: askedIdsSchema })

// the skin each player wore last on each legend they have a match with
export const lastSkinsSchema = z
  .object({
    skins: z.array(
      z.object({ brawlhallaId: brawlhallaIdSchema, legendKey: z.string(), skinId: z.number().int() }).strict(),
    ),
  })
  .strict()
  .meta({ id: 'LastSkins' })

const myReplaySchema = z
  .object({
    uploadId: z.uuid(),
    fileName: z.string().nullable(),
    status: z.enum(['waiting', 'parsing', 'done', 'rejected']),
    rejection: replayUploadRejectionSchema.nullable(),
    matchId: matchIdSchema.nullable(),
    createdAt: dateTimeSchema,
  })
  .strict()
  .meta({ id: 'MyReplay' })

export const myReplaysSchema = z
  .object({
    replays: z.array(myReplaySchema),
    // whether there is anything in the visitor's list of older matches. left out when there isn't, and by an older api
    hasOlderMatches: z.boolean().optional(),
  })
  .strict()

const replayUploadOutcomeSchema = z
  .object({
    uploadId: z.uuid().nullable(),
    fileName: z.string(),
    status: z.enum(['queued', 'done', 'rejected']),
    matchId: matchIdSchema.nullable(),
    rejection: replayUploadRejectionSchema.nullable(),
  })
  .strict()

export const replayUploadResultSchema = z
  .object({ outcomes: z.array(replayUploadOutcomeSchema) })
  .strict()
  .meta({ id: 'ReplayUploadResult' })

export const replayUploadInputSchema = z.object({
  files: z.array(z.file()).min(1).max(MAX_REPLAYS_PER_UPLOAD),
  // when each file was last changed on the uploader's computer, in ms since 1970 and in the order of the files, as
  // multipart doesn't carry it. the game writes a replay as its match ends, so it says when the match was played
  lastModifiedMs: z.array(z.coerce.number()).max(MAX_REPLAYS_PER_UPLOAD).optional(),
})

// whether the visitor may see replays and match pages (everyone once they're open, operators before that), and
// whether they may upload: everyone who is signed in, which a site from before that asks here
export const replayAccessSchema = z
  .object({ isOpen: z.boolean(), canSee: z.boolean(), canUpload: z.boolean() })
  .strict()
  .meta({ id: 'ReplayAccess' })

export type MatchSummaryContract = z.infer<typeof matchSummarySchema>
export type MatchDetailContract = z.infer<typeof matchDetailSchema>
export type LastSkinsContract = z.infer<typeof lastSkinsSchema>
export type PlayerMatchesContract = z.infer<typeof playerMatchesSchema>
export type OlderMatchesContract = z.infer<typeof olderMatchesSchema>
export type RecentMatchesContract = z.infer<typeof recentMatchesSchema>
export type MatchListQueue = (typeof matchListQueues)[number]
export type MatchPageInput = z.infer<typeof matchPageInputSchema>
export type MatchListInput = z.infer<typeof matchListInputSchema>
export type RecentMatchesInput = z.infer<typeof recentMatchesInputSchema>
export type MatchStringContract = z.infer<typeof matchStringSchema>
export type MyMatchesContract = z.infer<typeof myMatchesSchema>
export type MyReplayContract = z.infer<typeof myReplaySchema>
export type MyReplaysContract = z.infer<typeof myReplaysSchema>
export type ReplayUploadResultContract = z.infer<typeof replayUploadResultSchema>
