import { describe, expect, test } from 'bun:test'
import { pauseScrollAnchoring } from '../src/components/scroll-anchoring'

function fakeRoot() {
  return { style: { overflowAnchor: '' } }
}

describe('pauseScrollAnchoring', () => {
  test('turns scroll anchoring off until the panel has finished animating', async () => {
    const root = fakeRoot()

    pauseScrollAnchoring(root, 20)

    expect(root.style.overflowAnchor).toBe('none')

    await Bun.sleep(40)

    expect(root.style.overflowAnchor).toBe('')
  })

  test('a second toggle during the animation keeps anchoring off until it ends too', async () => {
    const root = fakeRoot()

    pauseScrollAnchoring(root, 40)
    await Bun.sleep(25)
    pauseScrollAnchoring(root, 40)
    await Bun.sleep(25)

    expect(root.style.overflowAnchor).toBe('none')

    await Bun.sleep(30)

    expect(root.style.overflowAnchor).toBe('')
  })
})
