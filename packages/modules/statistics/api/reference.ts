import type { PublicApiSection } from '@brawltome/foundation'

export const legendsSection: PublicApiSection = {
  name: 'legends',
  title: 'Legends',
  description: [
    'Who plays a legend best. In ranked 1v1 a player has an Elo on every legend they pick, next to their own Elo.',
    '',
    '## Boards',
    '',
    'A legend has a board of everybody with 1800 Elo or more and at least 10 games on it this season. We look at a player',
    'again usually within two hours of a game, later when many play near the end of a season. `seenAt` says when that was.',
    'Both ratings are from that look, so `oneVsOne` can be behind their standing in [Players](/docs/reference/players).',
    '',
    "`rank` on a player's places is where they stand on the boards of their legends, the same places the boards show.",
    '',
    'A new season starts with empty boards, and they take a few days to fill. Until we notice the new season, which can',
    'take the rest of its first day, a board still has the old number and players of both.',
  ].join('\n'),
}
