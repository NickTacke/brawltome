// a made-up line in bh-native's format 1 (see the service interface), with the game's stats dump keys as they appear
// on VM 106; names and ids are invented, the repo is public

export type FakePlayer = {
  slot: number
  brawlhallaId: number
  name: string
  team?: number
  skinId?: number
  startingStocks?: number
  deaths?: number
}

export type FakeLineOptions = {
  players?: FakePlayer[]
  exit?: number
  format?: number
  patch?: string
  seconds?: number
  firstKoStep?: number
  isReliable?: boolean
  // other is free for all, 3v3 and the brawl of the week
  queue?: 'ranked' | 'unranked' | 'other' | 'custom'
  // left out, a custom room has none, as older parsers left it
  hasTimeline?: boolean
  // a timed match, whose stats dump scores each player; stock dumps have no score
  timed?: boolean
}

const defaultPlayers: FakePlayer[] = [
  { slot: 1, brawlhallaId: 1001, name: 'Alpha' },
  { slot: 2, brawlhallaId: 1002, name: 'Bravo' },
]

function playerStats(player: FakePlayer, isTimed: boolean) {
  return {
    BrawlhallaID: player.brawlhallaId,
    PlayerName: player.name,
    DamageDealt: 322.22,
    DamageTaken: 547.65,
    TotalDodges: 8,
    AirDodges: 7,
    Dashes: 19,
    DashJumps: 1,
    TotalJumps: 105,
    AirJumps: 70,
    TimeInAir: 122256,
    TimeOnGround: 29520,
    TimeOnWall: 1600,
    KOs: 1,
    Deaths: player.deaths ?? 4,
    Suicides: 0,
    Clashes: 1,
    ...(isTimed ? { Score: 38 } : {}),
    Loadout: { LegendName: 'IMUGI', LegendID: 65, ...(player.skinId ? { SkinID: player.skinId } : {}) },
    Axe: { Uses: 12, Hits: 5 },
    Unarmed: { Uses: 3, Hits: 1 },
    Sequence: [1, 2, 3],
  }
}

// a player who stands still all match, so the line's timeline reads like a real one
const standingState = {
  damage: [[375, 0]],
  status: [[375, 'live']],
  inAir: [[375, false]],
  onWall: [[375, false]],
  weapon: [[375, 'Unarmed']],
  move: [[375, '']],
  hitstun: [[375, false]],
  dodging: [[375, false]],
  airJumpsUsed: [[375, 0]],
  input: [[375, 0]],
}

function stateOf({ startingStocks = 3 }: FakePlayer) {
  return {
    ...standingState,
    stocks: [
      [375, startingStocks],
      [1328, startingStocks - 1],
    ],
  }
}

// an exit other than 0 gives an error line
export function makeLine(options: FakeLineOptions = {}): string {
  const players = options.players ?? defaultPlayers
  const exit = options.exit ?? 0
  const queue = options.queue ?? 'ranked'

  if (exit !== 0) {
    return JSON.stringify({
      replay: 'job.replay',
      exit,
      error: 'made-up error',
      replayVersion: '270',
      gameVersion: '271',
    })
  }

  const stats: Record<string, unknown> = {
    GameDuration: 180000,
    BuildVersion: options.patch ?? '11.00',
    ReplayVersion: 271,
    GameMode: options.timed ? 'Timed' : 'Stock',
    Teams: false,
    MapID: 136,
    MapName: 'Big Crystal Temple',
  }

  for (const player of players) {
    stats[`Player${player.slot}`] = playerStats(player, options.timed ?? false)
  }

  const match = {
    map: { id: 136, name: 'Big Crystal Temple' },
    rules: {
      mode: options.timed ? { id: 1, name: 'Timed' } : { id: 2, name: 'Stock' },
      queue,
      isRanked: queue === 'ranked',
      isCustom: queue === 'custom',
      hasTeams: false,
      hasTeamDamage: false,
      stocks: 3,
    },
    players: players.map((player) => ({
      slot: player.slot,
      brawlhallaId: player.brawlhallaId,
      name: player.name,
      team: player.team ?? 0,
      legend: { id: 65, name: 'IMUGI' },
    })),
  }

  const hasTimeline = options.hasTimeline ?? queue !== 'custom'

  const timeline = !hasTimeline
    ? undefined
    : {
        stepMs: 16,
        startStep: 375,
        endStep: 4343,
        events: [
          { step: 579, type: 'hit', attacker: 2, target: 1, move: 'AxeSide', weapon: 'Axe', damage: 9.7, x: 1, y: 2 },
          { step: options.firstKoStep ?? 1328, type: 'ko', player: 1, killer: 2, damage: 83.04 },
        ],
        state: Object.fromEntries(players.map((player) => [player.slot, stateOf(player)])),
        positions: {
          every: 4,
          ...Object.fromEntries(players.map((player) => [player.slot, { from: 375, x: [0], y: [0] }])),
        },
      }

  const isReliable = options.isReliable ?? true

  return JSON.stringify({
    replay: 'job.replay',
    exit: 0,
    patch: options.patch ?? '11.00',
    frames: 4343,
    seconds: options.seconds ?? 12.5,
    stats,
    format: options.format ?? 1,
    match,
    ...(timeline ? { timeline } : {}),
    reliability: {
      isReliable,
      checks: [
        { name: 'mode', passed: true, detail: '' },
        { name: 'damage', passed: isReliable, detail: isReliable ? '' : 'off by 1' },
      ],
      unchecked: ['weapon', 'move'],
    },
  })
}

export type ArtTimeline = Record<string, unknown> & {
  state: Record<string, Record<string, unknown>>
  animations: unknown[]
  objects: Array<Record<string, unknown>>
  sidekicks: Array<Record<string, unknown>>
}

export type ArtLine = {
  patch: string
  seconds: number
  match: { map: Record<string, unknown>; players: Array<Record<string, unknown>> }
  timeline?: ArtTimeline
  reliability: { unchecked: string[] }
}

// a line with what the art export reads: each player's look and animations, an effect and a sidekick. edit changes it
// for a test
export function makeArtLine(edit: (line: ArtLine, timeline: ArtTimeline) => void = () => {}): string {
  const line = JSON.parse(makeLine()) as ArtLine
  const timeline = line.timeline as ArtTimeline

  for (const player of line.match.players) {
    player.look = {
      skin: { id: 1, name: 'Base' },
      colorScheme: { id: 1, name: 'Classic' },
      weaponSkins: [{ weapon: 'Axe', id: 2, name: 'Axe' }],
    }

    Object.assign(timeline.state[String(player.slot)] ?? {}, {
      animation: [
        [375, 0, 0, 1],
        [500, 1, 0, 1],
      ],
      look: [[375, 0]],
    })
  }

  Object.assign(timeline, {
    animations: [
      ['Animation_Imugi', 'Ready'],
      ['Animation_Imugi', 'Idle'],
    ],
    playerLooks: [{ customArt: [['Gfx_Imugi.swf', 'Imugi', 1]], colorSwaps: [[1, 2, 0]] }],
    objectAnimations: [['a__Effects', 'Hit']],
    objectLooks: [],
    objects: [
      {
        from: 579,
        to: 600,
        owner: 2,
        file: 'SFX_1.swf',
        class: 'a__Effects',
        animation: [[579, 0, 0, 1]],
        transform: [[579, 1, 0, 0, 1, 0, 0]],
      },
    ],
    sidekicks: [{ file: 'Gfx_Robots.swf', look: 0, animation: [[375, 0, 0, 1]], states: [[375, 'idle']] }],
  })

  edit(line, timeline)

  return JSON.stringify(line)
}
