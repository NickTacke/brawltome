// turns what the viewer hands an art adapter into the poses the art is drawn from, and lines the viewer's animations
// up with the art's. the manifest lists a match's animations in the timeline's own order, so the two agree in an
// export drawn from the same line; the name decides where they don't
import type { AnimationName, ObjectPose, PlayerPose, ReplayTimelineInput } from '@brawltome/replay-core'
import type { AnimationFrame, BubbleDrawing, ObjectDrawing, PlayerDrawing } from '../art-adapter'

// the animations an art pack draws: the manifest's list, and where each name first appears in it
export type ArtAnimations = { names: Array<[string, string]>; byName: Map<string, number> }

export const animationKey = (animation: AnimationName) => `${animation.class}\n${animation.name}`

// an animation listed twice is the same art either time, so the first of its indexes answers for the name
export function artAnimations(names: Array<[string, string]>): ArtAnimations {
  const byName = new Map<string, number>()

  names.forEach(([animationClass, name], index) => {
    const key = animationKey({ class: animationClass, name })

    if (!byName.has(key)) {
      byName.set(key, index)
    }
  })

  return { names, byName }
}

// animationIndexOf is the index the art packs know a drawing's animation by: the drawing's own, as long as the
// manifest names the same animation there, so an animation the line lists twice keeps its own entry. only a manifest
// that numbers them differently falls back to the name
export function animationIndexOf(animations: ArtAnimations, animation: AnimationFrame): number {
  const named = animations.names[animation.index]

  if (named && named[0] === animation.class && named[1] === animation.name) {
    return animation.index
  }

  return animations.byName.get(animationKey(animation)) ?? animation.index
}

// objectLooksOf is the look each object is drawn in, by its place in the timeline. the replay api's timeline carries
// the looks and the viewer passes each drawing its own; the site's trimmed playback drops them, and then the objects'
// own entries are the only place left to read them from
export function objectLooksOf(timeline: ReplayTimelineInput): Array<number | null> {
  return (timeline.objects ?? []).map((object) => object.look ?? null)
}

export function playerPoseOf(drawing: PlayerDrawing, animations: ArtAnimations): PlayerPose {
  return {
    animationIndex: animationIndexOf(animations, drawing.animation),
    frame: Math.floor(drawing.animation.frame),
    facingRight: drawing.facingRight,
    x: drawing.x,
    y: drawing.y,
    weapon: drawing.weapon,
    look: drawing.look?.index,
    tint: drawing.tint,
    tilt: drawing.tilt,
  }
}

export function objectPoseOf(
  drawing: ObjectDrawing,
  animations: ArtAnimations,
  looks: Array<number | null>,
): ObjectPose {
  const look = drawing.look?.index ?? looks[drawing.index] ?? null

  return {
    index: drawing.index,
    animationIndex: animationIndexOf(animations, drawing.animation),
    look: look === null ? '-' : String(look),
    frame: Math.floor(drawing.animation.frame),
    matrix: drawing.matrix,
    alpha: drawing.alpha,
    tint: drawing.tint,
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
