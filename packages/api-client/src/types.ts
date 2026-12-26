import type { apiErrorCodes } from './generated/error-codes'
import type { operations } from './generated/openapi'

type Responses<TOperation extends keyof operations> = operations[TOperation]['responses']

type JsonContent<TResponse> = TResponse extends { content: { 'application/json': infer TBody } } ? TBody : never

export type PlayerAnswer = JsonContent<Responses<'player.byId'>[200]>
export type PlayersAnswer = JsonContent<Responses<'player.byIds'>[200]>
export type FoundPlayersAnswer = JsonContent<Responses<'player.search'>[200]>
export type PlayerHistory = JsonContent<Responses<'player.history'>[200]>

export type LadderAnswer = JsonContent<Responses<'player.ladder'>[200]>

export type Player = PlayerAnswer['player']
export type FoundPlayer = FoundPlayersAnswer['players'][number]
// what a standing has in every mode; 1v1 adds the rank and 2v2 the partner
export type RankedStanding = NonNullable<Player['ranked']['soloTwoVsTwo']>
export type OneVsOneStanding = NonNullable<Player['ranked']['oneVsOne']>
export type TeamStanding = Player['ranked']['twoVsTwo'][number]
export type LadderHistory = PlayerHistory['ladders'][number]
export type RankedMode = LadderHistory['mode']
export type RatingPoint = LadderHistory['points'][number]
// null in the 2v2 modes
export type PlaySession = NonNullable<LadderHistory['sessions']>[number]

export type RegionLadder = LadderAnswer['ladders'][number]
export type LadderStep = RegionLadder['steps'][number]
export type LadderRegion = NonNullable<NonNullable<operations['player.ladder']['parameters']['query']>['region']>

export type LegendPlayersAnswer = JsonContent<Responses<'statistics.legendPlayers'>[200]>
export type LegendPlayer = LegendPlayersAnswer['standings'][number]
export type LegendPlayersRegion = NonNullable<
  NonNullable<operations['statistics.legendPlayers']['parameters']['query']>['region']
>

export type PlayerLegendPlaces = JsonContent<Responses<'statistics.playerLegendPlaces'>[200]>
export type LegendPlace = PlayerLegendPlaces['places'][number]

export type GuildAnswer = JsonContent<Responses<'clan.guild'>[200]>
export type GuildsAnswer = JsonContent<Responses<'clan.guilds'>[200]>
export type GuildOrder = GuildsAnswer['order']
export type GuildStanding = GuildsAnswer['standings'][number]
// a guild as the list has it; GuildDetail adds its members and what it says about itself
export type Guild = GuildStanding['guild']
export type GuildDetail = GuildAnswer['guild']
export type GuildMember = GuildDetail['members'][number]

export type ReplayParse = JsonContent<Responses<'replays.byId'>[200]>
export type ParseStatus = ReplayParse['status']
export type ReplayVisibility = ReplayParse['visibility']
export type ReplayData = JsonContent<Responses<'replays.data'>[200]>
export type ReplayTimeline = JsonContent<Responses<'replays.timeline'>[200]>
export type ReplayArt = JsonContent<Responses<'replays.art'>[200]>
export type ArtState = ReplayArt['state']

export type ReplayMatch = ReplayData['match']
export type ReplayMatchResult = ReplayMatch['result']
export type ReplayPlayer = ReplayMatch['players'][number]
export type ReplayPlayerStats = ReplayData['stats'][number]
export type ReplayWeaponStats = ReplayPlayerStats['weaponStats'][number]
// the data and the timeline send the same events
export type ReplayEvent = ReplayTimeline['events'][number]
export type ReplayEventType = ReplayEvent['type']
// one kind of event: ReplayEventOf<'ko'>
export type ReplayEventOf<Type extends ReplayEventType> = Extract<ReplayEvent, { type: Type }>
export type ReplayPlayerState = ReplayTimeline['state'][number]
// null in a timeline from an older parser version
export type ReplayStage = NonNullable<ReplayTimeline['stage']>
export type ReplayMotion = NonNullable<ReplayTimeline['motion']>[number]
export type ReplayHitboxRun = NonNullable<ReplayTimeline['hitboxes']>[number]
export type ReplayHurtbox = NonNullable<ReplayTimeline['hurtboxes']>[number]
export type ReplayLaunch = NonNullable<ReplayTimeline['launches']>[number]
export type ReplayCast = NonNullable<ReplayTimeline['casts']>[number]

// every error code an endpoint documents, read from the public document so a new one shows up here
export type ApiErrorCode = (typeof apiErrorCodes)[number]
