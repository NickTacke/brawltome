import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import type { BannerSide } from '../ui/overlay/Overlay'
import { Overlay } from '../ui/overlay/Overlay'
import type { Card, CardData, Known, OverlayView } from '../ui/overlay/overlay-view'
import { SoloCard } from '../ui/overlay/SoloCard'
import { TeammateCard } from '../ui/overlay/TeammateCard'
import { elementWithClass, partOf, textOf } from './markup'

function fixture(name: string): OverlayView {
  const file = path.join(import.meta.dir, 'fixtures', `overlay-view-${name}.json`)

  return JSON.parse(readFileSync(file, 'utf8'))
}

function render(view: OverlayView, bannerSide: BannerSide = 'left'): string {
  const ignore = () => {}

  return renderToStaticMarkup(
    <Overlay
      view={view}
      monitorHeightPx={1080}
      bannerSide={bannerSide}
      onOpenProfile={ignore}
      onRetry={ignore}
      onResize={ignore}
    />,
  )
}

function withSoloData(view: OverlayView, data: CardData): OverlayView {
  const [card] = view.cards

  if (card?.kind !== 'solo') {
    throw new Error('expected a solo card in the fixture')
  }

  return { ...view, cards: [{ ...card, data }] }
}

function withSoloName(view: OverlayView, name: string): OverlayView {
  const [card] = view.cards

  if (card?.kind !== 'solo') {
    throw new Error('expected a solo card in the fixture')
  }

  return { ...view, cards: [{ ...card, player: { ...card.player, name } }] }
}

// a player the game's memory holds nothing about, like one in another playlist's first match
function withoutMemory(view: OverlayView): OverlayView {
  const [card] = view.cards

  if (card?.kind !== 'solo') {
    throw new Error('expected a solo card in the fixture')
  }

  return { ...view, cards: [{ ...card, known: null }] }
}

function withKnown(view: OverlayView, known: Known): OverlayView {
  const [card] = view.cards

  if (card?.kind !== 'solo') {
    throw new Error('expected a solo card in the fixture')
  }

  return { ...view, cards: [{ ...card, known }] }
}

describe('cards from memory', () => {
  test('a card shows the Elo, base tier and games before the lookup answers, without a spinner', () => {
    const html = render(fixture('solo-loading'))

    expect(textOf(partOf(html, 'sub'))).toBe('Diamond')
    expect(html).toContain('src="/banners/Diamond.png"')
    expect(textOf(partOf(html, 'figures'))).toBe('2130Elo / peak1,204 games')
    expect(html).toContain('peak-bar')
    expect(html).not.toContain('class="spinner"')
  })

  test('a failed lookup keeps the memory figures and says why where the win rate goes', () => {
    const html = render(fixture('solo-failed'))

    expect(textOf(partOf(html, 'figures'))).toBe('2130Elo—BrawlTome is down')
    expect(html).not.toContain('Retry')
  })

  test('a player in placement shows how far, and no banner', () => {
    const html = render(withKnown(fixture('solo-loading'), { rating: 1186, games: 3, isValhallan: false }))

    expect(textOf(partOf(html, 'sub'))).toBe('Placement 3/10')
    expect(html).toContain('banner-empty')
  })

  test('the Elo from memory wins over an older one from the lookup', () => {
    const html = render(withKnown(fixture('solo-ranked'), { rating: 2141, games: 1205, isValhallan: false }))

    expect(textOf(partOf(html, 'figures'))).toContain('2141/ 2204')
  })

  test('a Valhallan is Valhallan before the lookup answers, in a 1v1 and in every 2v2 row', () => {
    const known = { rating: 2240, games: 180, isValhallan: true }
    const solo = render(withKnown(fixture('solo-loading'), known))
    const team = fixture('team')

    const cards = team.cards.map((card) =>
      card.kind === 'team' ? { ...card, players: card.players.map((player) => ({ ...player, known })) } : card,
    )

    const teammate = { kind: 'teammate' as const, player: { brawlhallaId: 7, name: 'Fox', legend: 'Ember' }, known }
    const twoVsTwo = render({ ...team, cards: [...cards, teammate] })

    expect(textOf(partOf(solo, 'sub'))).toBe('Valhallan')
    expect(solo).toContain('src="/banners/Valhallan.png"')
    expect(textOf(twoVsTwo).match(/Valhallan·2240/g)).toHaveLength(2)
    expect(textOf(partOf(twoVsTwo, 'teammate-card'))).toContain('Your teammate·Valhallan')
  })

  test('the banner beside two Valhallans without a team of their own is a Valhallan one', () => {
    const bannerWith = (areValhallan: [boolean, boolean]) => {
      const team = fixture('team')

      const cards = team.cards.map((card): Card => {
        if (card.kind !== 'team' || card.data.state !== 'ready') {
          return card
        }

        const players = card.players.map((player, index) => ({
          ...player,
          known: { rating: 2400, games: 180, isValhallan: areValhallan[index] ?? false },
        }))

        return { ...card, data: { ...card.data, standing: null }, players }
      })

      return render({ ...team, cards })
    }

    expect(bannerWith([true, true])).toContain('src="/banners/Valhallan.png"')
    expect(bannerWith([true, false])).toContain('src="/banners/Diamond.png"')
  })

  test('a random teammate gets a card under the opponents', () => {
    const team = fixture('team')

    const view: OverlayView = {
      ...team,
      cards: [
        ...team.cards,
        {
          kind: 'teammate',
          player: { brawlhallaId: 7, name: 'Fox', legend: 'Ember' },
          known: { rating: 1987, games: 117, isValhallan: false },
        },
      ],
    }

    const html = render(view)

    expect(textOf(partOf(html, 'teammate-card'))).toBe('FoxYour teammate·Platinum1987Their 2v2 Elo117games')
  })
})

describe('profile links', () => {
  test('a 1v1 card opens the profile from its head, not from the whole card', () => {
    const view = fixture('solo-ranked')
    const [card] = view.cards

    if (card?.kind !== 'solo') {
      throw new Error('expected a solo card in the fixture')
    }

    const opened: number[] = []

    const rankedCard = SoloCard({
      player: card.player,
      known: card.known,
      data: card.data,
      onOpenProfile: (brawlhallaId) => opened.push(brawlhallaId),
      onRetry: () => {},
    })

    elementWithClass(rankedCard, 'card-link')?.onClick?.()

    const html = render(view)

    expect(opened).toEqual([card.player.brawlhallaId])
    expect(html).toContain('<div class="card"><span class="banner-slot">')
    expect(textOf(partOf(html, 'card-link'))).toBe('ShinigamiDiamond·#48')
  })

  test("a random teammate's card opens their profile from its head", () => {
    const opened: number[] = []

    const teammateCard = TeammateCard({
      player: { brawlhallaId: 7, name: 'Fox', legend: 'Ember' },
      known: { rating: 1987, games: 117, isValhallan: false },
      onOpenProfile: (brawlhallaId) => opened.push(brawlhallaId),
    })

    elementWithClass(teammateCard, 'card-link')?.onClick?.()

    expect(opened).toEqual([7])
  })
})

describe('overlay cards', () => {
  test('a ranked card shows tier, rank, Elo, peak, win rate and games, and no region', () => {
    const html = render(fixture('solo-ranked'))

    expect(textOf(partOf(html, 'name'))).toBe('Shinigami')
    expect(textOf(partOf(html, 'sub'))).toBe('Diamond·#48')
    expect(html).toContain('src="/banners/Diamond.png"')
    expect(html).toContain('src="/legends/hattori.png"')
    expect(textOf(partOf(html, 'figures'))).toBe('2130/ 2204Elo / peak61%1,204 games')
    expect(html).toContain('class="stat-value rate rate-high"')
    expect(html).not.toContain('class="spinner"')
  })

  test('a refresh with memory figures on the card shows the stored figures plainly, without a spinner', () => {
    const html = render(fixture('solo-refreshing'))

    expect(html).not.toContain('is-refreshing')
    expect(html).not.toContain('class="spinner"')
    expect(textOf(partOf(html, 'figures'))).toContain('2130')
  })

  test('a card with stored data that is refreshing shows the spinner', () => {
    const html = render(withoutMemory(fixture('solo-refreshing')))

    expect(textOf(partOf(html, 'sub'))).toBe('Diamond·#48')
    expect(html).toContain('class="spinner"')
    expect(html).toContain('is-refreshing')
    expect(textOf(partOf(html, 'figures'))).toContain('2130')
  })

  test('an unknown player reads No ranked data and has no figures', () => {
    const html = render(withoutMemory(fixture('solo-no-data')))

    expect(textOf(partOf(html, 'sub'))).toBe('No ranked data')
    expect(html).not.toContain('figures')
    expect(html).not.toContain('/banners/')
  })

  test('a failed card says why and when it tries again', () => {
    const html = render(withoutMemory(fixture('solo-failed')))

    expect(textOf(partOf(html, 'sub'))).toBe('BrawlTome is down')
    expect(textOf(partOf(html, 'note'))).toBe('Try again in 4s')
    expect(textOf(partOf(html, 'text-button'))).toBe('Retry')
  })

  test('a failed card still opens the profile from its head', () => {
    const view = withoutMemory(fixture('solo-failed'))
    const [card] = view.cards

    if (card?.kind !== 'solo') {
      throw new Error('expected a solo card in the fixture')
    }

    const opened: number[] = []
    const ignore = () => {}

    const failedCard = SoloCard({
      player: card.player,
      known: null,
      data: card.data,
      onOpenProfile: (brawlhallaId) => opened.push(brawlhallaId),
      onRetry: ignore,
    })

    const html = render(view)

    elementWithClass(failedCard, 'card-link')?.onClick?.()

    expect(opened).toEqual([91913839])
    expect(textOf(partOf(html, 'card-link'))).toBe('ShinigamiBrawlTome is down')
    expect(partOf(html, 'card-link')).not.toContain('Retry')
  })

  test('a failed card without a retry has no retry row', () => {
    const failed: CardData = { state: 'failed', reason: 'updateRequired', retryInSeconds: null, canRetry: false }
    const html = render(withSoloData(withoutMemory(fixture('solo-failed')), failed))

    expect(textOf(partOf(html, 'sub'))).toBe('Update BrawlTome')
    expect(html).not.toContain('plain-row')
  })

  test('a loading card without memory data shows the name and legend', () => {
    const html = render(withoutMemory(fixture('solo-loading')))

    expect(textOf(partOf(html, 'name'))).toBe('Shinigami')
    expect(html).toContain('src="/legends/hattori.png"')
    expect(partOf(html, 'figures')).toContain('placeholder')
    expect(html).toContain('banner-empty')
    expect(html).toContain('class="spinner"')
    expect(textOf(partOf(html, 'figures'))).toBe('')
  })

  test('a team card shows the team Elo and each personal 2v2 Elo with its tier', () => {
    const html = render(fixture('team'))

    expect(textOf(partOf(html, 'team-figures'))).toBe('2284/ 2301Team Elo / peak57%90 games')
    expect(partOf(html, 'banner-slot')).toContain('src="/banners/Diamond.png"')
    expect(textOf(partOf(html, 'players'))).toBe('ShinigamiDiamond·2190tidecallerDiamond·2075')
    expect(html).toContain('src="/legends/petra.png"')
    expect(html).not.toContain('1v1')
  })

  test('a new duo without a stored team rating shows the average personal 2v2 elo and its tier', () => {
    const view = fixture('team')
    const [card] = view.cards

    if (card?.kind !== 'team') {
      throw new Error('expected a team card in the fixture')
    }

    const html = render({
      ...view,
      cards: [{ ...card, data: { state: 'ready', standing: null, isRefreshing: false } }],
    })

    expect(textOf(partOf(html, 'team-figures'))).toBe('2133Team avg')
    expect(partOf(html, 'banner-slot')).toContain('src="/banners/Diamond.png"')
  })

  test('a team card without memory ratings falls back to 1v1 Elo, then to nothing', () => {
    const html = render(fixture('team-bare'))

    expect(textOf(partOf(html, 'team-figures'))).toBe('—2v2 team')
    expect(html).not.toContain('/banners/')
    expect(textOf(partOf(html, 'players'))).toBe('Shinigami1v1·2130tidecaller')
  })

  test('a known player with no games this season shows zeros, not No ranked data', () => {
    const ranked = withoutMemory(fixture('solo-ranked'))

    const zeroGames: CardData = {
      state: 'ranked',
      tier: 'Tin 0',
      rating: 782,
      peakRating: 782,
      regionRank: null,
      wins: 0,
      games: 0,
      isRefreshing: false,
    }

    const html = render(withSoloData(ranked, zeroGames))

    expect(textOf(partOf(html, 'sub'))).toBe('Tin 0')
    expect(textOf(partOf(html, 'figures'))).toBe('782/ 782Elo / peak—0 games')
    expect(html).not.toContain('No ranked data')
  })

  test('a name with markup is text', () => {
    const markup = render(withSoloName(fixture('solo-ranked'), '<img src=x onerror=alert(1)>'))

    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(markup).not.toContain('<img src=x')
  })

  test('a player without a known legend gets the ? portrait', () => {
    const view = fixture('solo-ranked')
    const [card] = view.cards

    if (card?.kind !== 'solo') {
      throw new Error('expected a solo card in the fixture')
    }

    const html = render({ ...view, cards: [{ ...card, player: { ...card.player, legend: null } }] })

    expect(textOf(partOf(html, 'unknown'))).toBe('?')
    expect(html).not.toContain('/legends/')
  })

  test('the cards say which side the banner hangs on', () => {
    expect(render(fixture('solo-ranked'))).toContain('data-banner-side="left"')
    expect(render(fixture('solo-ranked'), 'right')).toContain('data-banner-side="right"')
  })
})
