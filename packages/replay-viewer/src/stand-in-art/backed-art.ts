import type { ArtAdapter } from '../art-adapter'

// the match's art with the stand-in behind it. art that has taken the match over may still be loading a player's
// sheet for the step shown; that player keeps their portrait until it is there, and the match plays on. the art says
// when more has arrived, which draws the frame again
export function backedBy(art: ArtAdapter, standIn: ArtAdapter): ArtAdapter {
  return {
    frameCount: (animation, kind) => art.frameCount?.(animation, kind),
    drawStage: (ctx, stage) => art.drawStage?.(ctx, stage),
    drawPlayer: (ctx, player) => {
      if (art.drawPlayer(ctx, player) === false) {
        standIn.drawPlayer(ctx, player)
      }
    },
    drawObject: (ctx, object) => art.drawObject?.(ctx, object),
    drawBubble: (ctx, bubble) => art.drawBubble?.(ctx, bubble),
    drawBubbleCover: (ctx, bubble) => art.drawBubbleCover?.(ctx, bubble),
    subscribe: (redraw) => art.subscribe?.(redraw) ?? (() => {}),
  }
}
