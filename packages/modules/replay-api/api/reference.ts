import type { PublicApiSection } from '@brawltome/foundation'

export const replayApiSection: PublicApiSection = {
  title: 'Replay API',
  description: [
    'Parses Brawlhalla `.replay` files into players, end-of-match stats and a timeline. Invite only.',
    '',
    '1. `POST /replay-api/parses` with the file.',
    '2. Poll `GET /replay-api/parses/{id}` every 10 s until `status` is `done` or `failed`.',
    '3. `GET /replay-api/parses/{id}/data`.',
    '',
    '### Publication and retention',
    '',
    '| Replay | Published | Data kept |',
    '| --- | --- | --- |',
    "| Ranked (`match.isRanked`) | As a BrawlTome match, on the players' profiles | As long as the match |",
    '| Unranked, custom | No | 7 days after the last upload of the file |',
    '',
    '### Limits',
    '',
    '| Limit | Scope | Error |',
    '| --- | --- | --- |',
    '| Requests per 15 min, set per key | All endpoints | `RATE_LIMITED` |',
    '| Uploads per day, set per key | `POST /replay-api/parses`, resets 00:00 UTC | `DAILY_LIMIT` |',
    '| 50 pending parses | `POST /replay-api/parses` | `TOO_MANY_PENDING` |',
    '',
    "Re-uploading a file returns its existing parse and doesn't count toward the daily limit.",
  ].join('\n'),
}
