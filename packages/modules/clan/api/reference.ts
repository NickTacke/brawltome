import type { PublicApiSection } from '@brawltome/foundation'

export const guildsSection: PublicApiSection = {
  name: 'guilds',
  title: 'Guilds',
  description: [
    'The guild rankings, and every guild in them with its members.',
    '',
    '## Orders',
    '',
    "- `lastWeek`: the game's own ranking of the last week that ended, its best 2,000. A few are left out",
    '  until we have seen their profile.',
    '- `allTime`: guild points earned in all.',
    '- `xp`: lifetime XP.',
    "- `averageElo`: the average 1v1 Elo of the members on this season's ladder, for guilds with at least 10 of them.",
    '',
    'A guild week starts on Thursday at 09:00 UTC. The game ranks the week before on Wednesday, around 10:15 UTC, and a',
    "guild's points of that week follow once we have counted them, the guilds the game ranks first, all within a day.",
    'Until then they are null.',
    '',
    '## How fresh it is',
    '',
    'We look at the guilds at the top about every 12 hours, and at their members once a day. For the others we get the',
    'points and XP once a week, and the members only when somebody opens the guild on BrawlTome. `seenAt` and',
    '`membersSeenAt` say when that was. The ratings of the members we know are at most an hour behind the ladder. For',
    'the Elo of each member, send their ids to [Players](/docs/reference/players), 100 at a time.',
  ].join('\n'),
}
