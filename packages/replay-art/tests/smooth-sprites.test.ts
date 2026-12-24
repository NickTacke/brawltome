// sprites are drawn with the smoother scaling, and the page's own drawing keeps its setting
import { expect, test } from 'bun:test'
import { drawObject } from '../src/draw.ts'
import { onePiecePose, onePieceReplay } from './one-piece-replay.ts'

class SettingsCanvas {
  imageSmoothingQuality = 'low'
  globalAlpha = 1
  readonly drawnWith: string[] = []
  private readonly saved: string[] = []

  save() {
    this.saved.push(this.imageSmoothingQuality)
  }

  restore() {
    this.imageSmoothingQuality = this.saved.pop() ?? this.imageSmoothingQuality
  }

  setTransform() {}

  drawImage() {
    this.drawnWith.push(this.imageSmoothingQuality)
  }
}

test('smooths what it draws, and only that', () => {
  const canvas = new SettingsCanvas()

  drawObject(canvas as unknown as CanvasRenderingContext2D, onePieceReplay({}), onePiecePose, [1, 0, 0, 1, 0, 0])

  expect(canvas.drawnWith).toEqual(['medium'])
  expect(canvas.imageSmoothingQuality).toBe('low')
})
