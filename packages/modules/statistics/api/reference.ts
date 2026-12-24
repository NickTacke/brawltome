import type { PublicApiSection } from '@brawltome/foundation'

export const legendsSection: PublicApiSection = {
  name: 'legends',
  title: 'Legends',
  description: [
    'Who plays a legend best. In ranked 1v1 a player has an Elo on every legend they pick, next to their own Elo.',
    '',
    '## Boards',
    '',
    'A legend has a board of everybody with 1800 Elo or more and at least 10 games on it this season. A new season starts',
    'with empty boards, and they take a few days to fill.',
    '',
    'We look at a player again within about a day of a game, and `seenAt` says when that was. Both ratings are from that',
    'look, so `oneVsOne` can be behind their standing in [Players](/docs/reference/players).',
  ].join('\n'),
}
