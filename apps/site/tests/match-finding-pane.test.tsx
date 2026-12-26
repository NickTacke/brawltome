import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { matchPlayersOf } from '../src/components/match/match-players'
import { readMatchStory } from '../src/components/match/page/match-story'
import { FindingPane, saidLanded } from '../src/components/match/page/player/FindingPane'
import { clipOfMoment } from '../src/components/match/page/player/moment-clip'
import { momentsLostBy } from '../src/components/match/page/player/own-moments'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const story = readMatchStory(insights)
const [player] = matchPlayersOf(insights)

describe('the times of a finding', () => {
  test('stand as lines without a screen when the match cannot be drawn', () => {
    const moments = momentsLostBy(story, player?.slot ?? 0).slice(0, 3)

    const times = moments.flatMap((moment) => {
      const clip = clipOfMoment(story, moment)

      return clip ? { moment, clip, caption: 'After a miss' } : []
    })

    const clips = times.map(({ clip }) => clip)
    const html = renderToStaticMarkup(<FindingPane times={times} clips={clips} story={story} replay={null} />)

    expect(html.match(/<button/g)).toHaveLength(3)
    expect(html).not.toContain('<canvas')
    expect(html).toContain('After a miss')
  })

  test('light their moves up as the hits land, all of them with the last one', () => {
    expect(saidLanded(0, 3, 2)).toBe(0)
    expect(saidLanded(1, 3, 2)).toBe(1)
    expect(saidLanded(2, 3, 1)).toBe(1)
    expect(saidLanded(3, 3, 4)).toBe(4)
  })
})
