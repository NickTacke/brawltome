// the first 30 of timeline.casts in a ranked 1v1 line by bh-native main-394e4ac-pgo (patch 11.02), as it wrote them,
// and one exhausted cast from a 2v2 line of that build. parents are indexes into the list, so the slice starts at 0

type CastRow = [step: number, player: number, move: string, powerId: number, flags: number, parent: number | null]

const rows: CastRow[] = [
  [400, 1, 'DashCloud', 1398, 0, null],
  [401, 1, 'JumpCloud1', 217, 0, null],
  [428, 1, 'LandingRecoverCloud', 1237, 0, null],
  [437, 1, 'JumpCloud1', 217, 0, null],
  [456, 1, 'JumpCloud2', 218, 0, null],
  [458, 2, 'JumpCloud1', 217, 0, null],
  [475, 1, 'JumpCloud3', 219, 0, null],
  [477, 2, 'JumpCloud2', 218, 0, null],
  [499, 2, 'JumpCloud3', 219, 0, null],
  [526, 1, 'LandingRecoverCloud', 1237, 0, null],
  [541, 1, 'DashCloud', 1398, 0, null],
  [542, 2, 'LandingRecoverCloud', 1237, 0, null],
  [547, 2, 'DashCloud', 1398, 0, null],
  [553, 1, 'BackdashCloud', 1580, 0, null],
  [559, 2, 'BackdashCloud', 1580, 0, null],
  [569, 1, 'JumpCloud1', 217, 0, null],
  [580, 2, 'JumpCloud1', 217, 0, null],
  [599, 1, 'LandingRecoverCloud', 1237, 0, null],
  [607, 1, 'DashCloud', 1398, 0, null],
  [622, 2, 'LandingRecoverCloud', 1237, 0, null],
  [627, 2, 'DashCloud', 1398, 0, null],
  [640, 2, 'LanceNeutral', 72, 2155872904, null],
  [648, 1, 'JumpCloud1', 217, 0, null],
  [654, 2, 'LanceNeutralCombo', 73, 2147484296, 21],
  [667, 2, 'LanceNeutralMiss', 75, 2147484296, 23],
  [677, 1, 'LandingRecoverCloud', 1237, 0, null],
  [687, 2, 'LanceDown', 97, 8389280, null],
  [708, 1, 'DashCloud', 1398, 0, null],
  [712, 2, 'LanceDownCombo', 98, 672, 26],
  [712, 1, 'JumpCloud1', 217, 0, null],
]

export function lineCasts() {
  return rows.map(([step, player, move, powerId, flags, parent]) => ({
    step,
    player,
    move,
    powerId,
    flags,
    exhausted: false,
    parent,
  }))
}

export function lineExhaustedCast() {
  return {
    step: 1888,
    player: 3,
    move: 'PistolAirUpHeavyExhaust',
    powerId: 176,
    flags: 10486088,
    exhausted: true,
    parent: null,
  }
}
