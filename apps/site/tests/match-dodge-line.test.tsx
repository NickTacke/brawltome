import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { DodgeLine } from '../src/components/match/page/below/DodgeLine'
import type { Dodge } from '../src/components/match/page/below/dodges'
import { readTeamKoMatch } from './match-fixtures'

const { insights } = readTeamKoMatch()
const longName = 'shoco (still ember main)'
const players = insights.summary.players.map((player) => ({ ...player, name: longName }))
const enemy = players[1]?.slot ?? null

const dodge: Dodge = {
  key: '0:10',
  slot: 0,
  step: 10,
  timeMs: 160,
  reason: 'string',
  end: 'hit',
  hitBy: enemy,
  enemy,
  way: 'up-out',
}

test('a long name is cut short instead of taking another row, and the whole way is still told on hover', () => {
  const html = renderToStaticMarkup(
    <DodgeLine dodge={dodge} place={1} count={63} saysReason punish={null} players={players} slot={0} />,
  )

  const way = /<span title="([^"]*)" class="([^"]*)"/.exec(html)

  expect(way?.[1]).toEndWith(`away from ${longName}`)
  expect(way?.[2]).toContain('truncate')
})
