// a match whose one object is a single piece, one unit wide, cut from the sheet given
import type { ObjectPose } from '@brawltome/replay-core'
import type { AnyArtGroup } from '../src/format.ts'
import type { Replay } from '../src/load.ts'
import { readPack } from '../src/pack.ts'
import { Animations, ArtSet } from '../src/placement.ts'
import { writePack } from './pack-writer.ts'

export function onePieceReplay(sheet: object): Replay {
  const group = { format: 4, sheets: [], pieces: [[0, 0, 0, 1, 1, 0, 0, 1, 1]], bones: { a_Body: [0] }, weapons: {} }

  const set = new ArtSet([0], () => group as unknown as AnyArtGroup)
  const draws = [{ name: 'a_Body', spriteFrame: 0, opacity: 1, matrix: [1, 0, 0, 1, 0, 0] as const }]
  const animations = new Animations()

  animations.add(readPack(writePack([{ index: 0, frameCount: 1, frames: new Map([[0, draws]]) }]).buffer), set)

  return {
    groups: [{ json: group, sheets: [sheet] }],
    objects: { animations, sets: new Map([['-', set]]) },
    isLoaded: () => true,
  } as unknown as Replay
}

export const onePiecePose: ObjectPose = {
  index: 0,
  animationIndex: 0,
  look: '-',
  frame: 0,
  matrix: [1, 0, 0, 1, 0, 0],
  alpha: 1,
  behind: false,
  owner: null,
}
