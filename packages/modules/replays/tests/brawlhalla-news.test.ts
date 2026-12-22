import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { patchOfTitle, readPatchNotes } from '../source/brawlhalla-news'

describe('the patch in the title of a post', () => {
  test.each([
    ['Brawlhalla x My Hero Academia Crossover Event – Patch 11.02', '11.02'],
    ['New Legend: Morgwyn &#038; In-Game Tournaments Phase 1 &#8211; Patch 11.01', '11.01'],
    ['Patch 10.04 &#8211; Balance, Bug Fixes, and Game Improvements', '10.04'],
    ['Patch Tomorrow! Balance, Improvements, Fixes, and Last Chance Brawlhalla: Combat Evolved – 10.03', '10.03'],
    ['Brawlhalla’s 10 Year Anniversary Celebration! – 10.00', '10.00'],
    ['Experimental Queue Returns &#038; Balance Updates – Patch Notes 9.13 (Part 2)', '9.13'],
    ['Challenges Preview Update, Bubble Bomb, Balance, and More! – Patch 9.02', '9.02'],
    ['Winter Update &#8212; 11.03', '11.03'],
    ['Patch Notes: 11.03', '11.03'],
    ['Patch v11.03', '11.03'],
    ['Patch 9.07 Balance Preview', null],
    ['Patch Preview 10.03 – Vampire Huntress Cassidy Brings Vengeance!', null],
    ['Visual Bug Fix – Patch 7.06a', null],
    ['The Quest for Glory Never Ends | Ranked Season 36', null],
    ['Items from $19.99', null],
  ])('%s', (title, patch) => {
    expect(patchOfTitle(title)).toBe(patch)
  })
})

describe('reading the patch notes', () => {
  const fetched = spyOn(globalThis, 'fetch')

  afterEach(() => {
    fetched.mockReset()
  })

  function answer(body: unknown, status = 200): void {
    fetched.mockResolvedValue(Response.json(body, { status }))
  }

  test('takes the posts that name a patch, with when they were posted', async () => {
    answer([
      { date_gmt: '2026-12-08T18:20:28', title: { rendered: 'Crossover Event – Patch 11.02' } },
      { date_gmt: '2026-12-01T18:00:00', title: { rendered: 'Double XP Weekend!' } },
    ])

    expect(await readPatchNotes()).toEqual([{ patch: '11.02', postedAt: new Date('2026-12-08T18:20:28.000Z') }])
  })

  test('fails when the site does, or no longer names patches as it did', async () => {
    answer({}, 503)
    expect(readPatchNotes()).rejects.toThrow('brawlhalla.com answered 503')

    answer([{ date_gmt: '2026-12-08T18:20:28', title: { rendered: 'Winter update' } }])
    expect(readPatchNotes()).rejects.toThrow('none of the 1 posts')
  })
})
