// turns what the viewer hands an art adapter into the poses the art is drawn from, and lines the viewer's animations
// up with the art's. the manifest lists a match's animations in the timeline's own order, so the two indexes agree;
// the viewer names an animation rather than numbering it, so the names are what the lookup is keyed by
import type { AnimationName, ObjectPose, PlayerPose, ReplayTimelineInput } from '@brawltome/replay-core'
import type { AnimationFrame, BubbleDrawing, ObjectDrawing, PlayerDrawing } from '../art-adapter'

export type AnimationIndexes = Map<string, number>

export const animationKey = (animation: AnimationName) => `${animation.class}\n${animation.name}`

// the first of a name's indexes: an animation listed twice is the same art either time
export function animationIndexes(names: Array<[string, string]>): AnimationIndexes {
  const indexes: AnimationIndexes = new Map()

  names.forEach(([animationClass, name], index) => {
    const key = animationKey({ class: animationClass, name })

    if (!indexes.has(key)) {
      indexes.set(key, index)
    }
  })

  return indexes
}

// animationIndexOf is the index the art packs know a drawing's animation by: the manifest's own, falling back to the
// timeline's for a name the manifest doesn't list
export function animationIndexOf(indexes: AnimationIndexes, animation: AnimationFrame): number {
  return indexes.get(animationKey(animation)) ?? animation.index
}

// objectLooksOf is the look each object is drawn in, by its index in the timeline. the viewer reads an object's look
// out of the timeline's objectLooks, which the site's trimmed playback leaves empty, so an ObjectDrawing can't carry
// it and the objects' own entries are what's left to read it from
export function objectLooksOf(timeline: ReplayTimelineInput): string[] {
  return (timeline.objects ?? []).map((object) =>
    object.look === undefined || object.look === null ? '-' : String(object.look),
  )
}

export function playerPoseOf(drawing: PlayerDrawing, indexes: AnimationIndexes): PlayerPose {
  return {
    animationIndex: animationIndexOf(indexes, drawing.animation),
    frame: Math.floor(drawing.animation.frame),
    facingRight: drawing.facingRight,
    x: drawing.x,
    y: drawing.y,
    weapon: drawing.weapon,
    look: drawing.look?.index,
    tint: drawing.tint,
  }
}

export function objectPoseOf(drawing: ObjectDrawing, indexes: AnimationIndexes, looks: string[]): ObjectPose {
  return {
    index: drawing.index,
    animationIndex: animationIndexOf(indexes, drawing.animation),
    look: looks[drawing.index] ?? '-',
    frame: Math.floor(drawing.animation.frame),
    matrix: drawing.matrix,
    alpha: drawing.alpha,
    behind: drawing.behind,
    owner: drawing.owner,
  }
}

// the bubble's art is an object of its own, drawn in no look and turned to the arrow's angle about its middle: the
// rule replay-core's bubbleMatrix states, which takes a whole Bubble the viewer doesn't pass on
export function bubblePoseOf(drawing: BubbleDrawing, animationIndex: number): ObjectPose {
  const radians = (drawing.angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)

  return {
    index: -1,
    animationIndex,
    look: '-',
    frame: 0,
    matrix: [cos, sin, -sin, cos, drawing.x, drawing.y],
    alpha: drawing.alpha,
    behind: false,
    owner: null,
  }
}
