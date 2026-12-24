// a canvas to draw on out of sight. browser only
export type Canvas = OffscreenCanvas | HTMLCanvasElement

export function canvasOf(width: number, height: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height)
  }

  return Object.assign(document.createElement('canvas'), { width, height })
}
