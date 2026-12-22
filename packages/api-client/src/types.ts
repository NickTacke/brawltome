import type { apiErrorCodes } from './generated/error-codes'
import type { operations } from './generated/openapi'

type Responses<TOperation extends keyof operations> = operations[TOperation]['responses']

type JsonContent<TResponse> = TResponse extends { content: { 'application/json': infer TBody } } ? TBody : never

export type ReplayParse = JsonContent<Responses<'replayApi.parse'>[200]>
export type ParseStatus = ReplayParse['status']
export type ReplayVisibility = ReplayParse['visibility']
export type ReplayData = JsonContent<Responses<'replayApi.data'>[200]>
export type ReplayTimeline = JsonContent<Responses<'replayApi.timeline'>[200]>
export type ReplayArt = JsonContent<Responses<'replayApi.art'>[200]>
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
