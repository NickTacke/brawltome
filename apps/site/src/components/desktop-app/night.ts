// an evening of ranked for the page to play, at the rank the visitor picks. every player is made up, since the
// results are too. the two matches the game's pictures show are played on the page, the earlier ones are only in
// the window's list

export type Opponent = {
  name: string
  legend: string
  // their own Elo in the queue, which the game says for a 2v2
  ownRating: number | null
}

export type Standing = {
  rating: number
  peakRating: number
  wins: number
  games: number
}

export type Teammate = { name: string; legend: string; rating: number; games: number }

export type NightMatch = {
  key: string
  mode: '1v1' | '2v2'
  opponents: Opponent[]
  // a player's own in a 1v1, the team's in a 2v2
  standing: Standing
  // whoever the game put beside a player who queued alone
  teammate: Teammate | null
  isWin: boolean
  eloBefore: number
  eloAfter: number
  // everybody in a match is in the rank the visitor picked
  tier: Rank
  // only in a 2v2: the player's own 2v2 Elo, which moves beside the team's
  own2v2: { before: number; after: number } | null
}

// a match that ended before the page starts playing
export type EarlierMatch = {
  key: string
  name: string
  legend: string
  isWin: boolean
  change: number
  minutesAgo: number
}

export type Night = {
  you: { name: string; tier: Rank; rating: number; wins: number; losses: number; change: number }
  // newest first
  earlier: EarlierMatch[]
  // in the order they are played
  matches: NightMatch[]
}

export const ranks = ['Tin', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Valhallan'] as const

export type Rank = (typeof ranks)[number]

export const defaultRank: Rank = 'Platinum'

// the player's 1v1 Elo before the 1v1, near the middle of the rank. every other Elo of the night is less than 100
// away from it and stays in the rank too
const ratings: Record<Rank, number> = {
  Tin: 812,
  Bronze: 1034,
  Silver: 1262,
  Gold: 1538,
  Platinum: 1842,
  Diamond: 2126,
  Valhallan: 2461,
}

const soloWin = 22
const teamWin = 26
const own2v2Win = 12

// the opponent is on Ragnir in the game's 1v1 pictures
function soloMatch(rank: Rank): NightMatch {
  const eloBefore = ratings[rank]
  const opponentRating = eloBefore + 31

  return {
    key: 'vexley',
    mode: '1v1',
    tier: rank,
    opponents: [{ name: 'Vexley', legend: 'ragnir', ownRating: null }],
    standing: { rating: opponentRating, peakRating: opponentRating + 44, wins: 231, games: 402 },
    teammate: null,
    isWin: true,
    eloBefore,
    eloAfter: eloBefore + soloWin,
    own2v2: null,
  }
}

// the 2v2 pictures show Koji and Wu Shang as the opponents and Onyx as the teammate. the player queued alone, so their
// team with Halden is new and its Elo still low
function teamMatch(rank: Rank): NightMatch {
  const teamRating = ratings[rank] - 18
  const eloBefore = teamRating - 71
  const own2v2Before = teamRating - 9

  return {
    key: 'tamago-brisk',
    mode: '2v2',
    tier: rank,
    opponents: [
      { name: 'tamago', legend: 'koji', ownRating: teamRating + 24 },
      { name: 'Brisk', legend: 'wu shang', ownRating: teamRating - 37 },
    ],
    standing: { rating: teamRating, peakRating: teamRating + 42, wins: 64, games: 118 },
    teammate: { name: 'Halden', legend: 'onyx', rating: teamRating - 52, games: 212 },
    isWin: true,
    eloBefore,
    eloAfter: eloBefore + teamWin,
    own2v2: { before: own2v2Before, after: own2v2Before + own2v2Win },
  }
}

const earlier: EarlierMatch[] = [
  { key: 'sorrel', name: 'Sorrel', legend: 'hattori', isWin: false, change: -11, minutesAgo: 6 },
  { key: 'nikko', name: 'nikko', legend: 'orion', isWin: true, change: 19, minutesAgo: 15 },
  { key: 'pip', name: 'Pip', legend: 'teros', isWin: true, change: 17, minutesAgo: 23 },
]

export function nightAt(rank: Rank): Night {
  return {
    // the name on the account in the game's pictures
    you: { name: 'brawltome.app', tier: rank, rating: ratings[rank], wins: 2, losses: 1, change: 25 },
    earlier,
    matches: [teamMatch(rank), soloMatch(rank)],
  }
}
