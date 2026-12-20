import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { useCountdown } from '../../src/hooks/useCountdown'

function Countdown({ targetAt }: { targetAt: number | null }) {
  const secondsLeft = useCountdown(targetAt)

  return <output>{secondsLeft === null ? 'none' : secondsLeft}</output>
}

describe('useCountdown', () => {
  test('counts whole seconds up to the target', () => {
    const html = renderToStaticMarkup(<Countdown targetAt={Date.now() + 11_500} />)

    expect(html).toBe('<output>12</output>')
  })

  test('stops at zero once the target has passed', () => {
    const html = renderToStaticMarkup(<Countdown targetAt={Date.now() - 5_000} />)

    expect(html).toBe('<output>0</output>')
  })

  test('has no value without a target', () => {
    const html = renderToStaticMarkup(<Countdown targetAt={null} />)

    expect(html).toBe('<output>none</output>')
  })
})
