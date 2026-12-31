# @brawltome/api-client

Reads Brawlhalla players, legends, guilds and replays from the BrawlTome API, with types for every answer.

For a player you get their names, their ranked standing and their rating history, and for a legend its best players.
The guilds come in four rankings, each with its members. For a `.replay` file you upload you get the match in it. The [API docs](https://api.brawltome.app/docs) describe every field.

## Install

```sh
npm i @brawltome/api-client
```

You need a key: make one on your [account page](https://brawltome.app/account). Works anywhere with `fetch`: Node
20.3+, Bun, Deno and edge runtimes. No dependencies.

## Example

`brawltome.ts` makes the client:

```ts
import { createClient } from '@brawltome/api-client'

export const brawltome = createClient({
  key: process.env.BRAWLTOME_KEY!,
})
```

`player.ts` finds a player by name or old name:

```ts
import { brawltome } from './brawltome'

const { players } = await brawltome.findPlayers('spung')

for (const { name, matchedName, ranked } of players) {
  console.log(name, matchedName, ranked.oneVsOne?.rating)
}
```

`upload.ts` sends a file and reads the match:

```ts
import { readFile } from 'node:fs/promises'
import { brawltome } from './brawltome'

const file = await readFile('match.replay')
const { id } = await brawltome.uploadReplay(file)

// about 10 seconds
const parse = await brawltome.waitForParse(id, { timeoutMs: 5 * 60_000 })

if (parse.status !== 'done') {
  throw new Error(`parse ${id} ended as ${parse.status} (${parse.failure ?? 'no reason'})`)
}

const { match } = await brawltome.getData(id)

console.log(match.mapName, match.result.winningSlots)
```

## Rating history

`getHistory` answers one season. Each ladder is 1v1, solo 2v2 or one 2v2 team, the 2v2 ones from 10 games on:

```ts
const since = new Date(Date.now() - 24 * 60 * 60_000)
const { ladders } = await brawltome.getHistory(58996266, { since })

for (const { mode, partner, before, points } of ladders) {
  const latest = points.at(-1) ?? before

  console.log(mode, partner?.name, before?.rating, latest?.rating)
}
```

`before` is the last point of the season ahead of `since`, and `points` is empty when nothing changed after it. A point
is a change BrawlTome saw, so several games can lie between two of them.
The [reference](https://api.brawltome.app/docs/reference/players) says how far back they go.

## A replay for a viewer

`getReplay(id)` answers everything [`@brawltome/replay-viewer`](https://www.npmjs.com/package/@brawltome/replay-viewer)
needs. Serve it from a route of your own:

```ts
// POST /api/replays, with the .replay file as the body
export const upload = async (request: Request) => Response.json(await brawltome.uploadReplay(await request.blob()))
// GET /api/replays/:id
export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))
```

| `state` | Has | Lasts |
| --- | --- | --- |
| `parsing` | `id` | about 10 s, longer for an older patch |
| `drawing` | `match` | 10 to 20 s, longer when busy or for an older patch |
| `ready` | `match`, `timeline`, `art` | |
| `failed` | `reason`, `match` when it was read | |

| `reason` | Means |
| --- | --- |
| `patch-not-supported` | the replay is from before patch 8.03, or too new for the parser yet; try a new one again after an update |
| `parse-failed` | the file couldn't be read |
| `expired` | the data was deleted, see [Limits](#limits) |
| `no-timeline` | no timeline was recorded, as in a custom room read by an older parser |
| `no-art` | the match isn't drawn, as in a custom room read before those had art |
| `art-failed` | the match couldn't be drawn; it may work the next day |

Within one process the client keeps the match of the last 200 replays it read, so a poll while the art is drawn
costs one request, and concurrent calls for one replay share one read. A new process, such as a fresh serverless
instance, starts empty.

`getReplay` starts the drawing of a match once it's read, so call it when somebody opens the replay. To store a result right
after an upload, `waitForParse` and `getData` are enough.

A `ready` replay's match and timeline don't change, but its art moves when BrawlTome redraws it: cache the answer
for minutes, not days. An unknown id or a spent rate limit throws a `BrawltomeApiError`; answer with its `status`.

## Private replays

A ranked or unranked replay you upload becomes a public match on BrawlTome with the file to download, from patch 10.09 on
also on its players' profiles. A custom room doesn't, until somebody uploads it on BrawlTome.
When a player asks to keep theirs off BrawlTome, send it as `private`:

```ts
const { id } = await brawltome.uploadReplay(file, { visibility: 'private' })

// later, when the player wants to share it
await brawltome.setVisibility(id, 'public')
```

All your own calls work the same for a private replay, `getReplay` and its art too. `setVisibility` also hides
replays you sent before, and doesn't count as an upload. `private` is about what BrawlTome shows, it doesn't protect the
data.

It covers the file, not the game: the match still shows on BrawlTome when one of its players uploads the same file there,
when somebody uploaded it there before you made it `private`, when another site sent it as `public`, or when an opponent
uploads their own recording.

## Ladders

`getLadder` says how good a rating is. Read it once and place as many players as you like:

```ts
const { season, ladders } = await brawltome.getLadder('1v1')
const { players } = await brawltome.getPlayers([58996266, 2752696])

for (const { name, ranked } of players) {
  const standing = ranked.oneVsOne

  if (standing?.season !== season) {
    continue
  }

  const ladder = ladders.find(({ region }) => region === standing.region)
  const step = ladder?.steps.filter(({ rating }) => rating <= standing.rating).at(-1)

  if (step) {
    console.log(`${name}: top ${step.topPercent}% in ${standing.region}`)
  }
}
```

A ladder only has the season running now, and a standing can be from an earlier one. It is counted at most every 15
minutes, so there is no use in asking more often.

## Legends

`getLegendPlayers` has the best players of a legend this season, 50 to a page:

```ts
const { legend, standings } = await brawltome.getLegendPlayers('ada', { region: 'EU' })

for (const { place, player, rating, oneVsOne } of standings) {
  console.log(`#${place} ${player.name}: ${rating} on ${legend.name}, ${oneVsOne.rating} overall`)
}
```

`getLegendPlaces` has where one player stands on the boards of all their legends:

```ts
const { places } = await brawltome.getLegendPlaces(58996266)

for (const { legend, rank, region } of places) {
  console.log(`#${rank.region} ${legend.name} in ${region}, #${rank.global} overall`)
}
```

A board starts at 1800 Elo and 10 games on the legend. It changes at most every 5 minutes, and each player usually
within two hours of a game.

## Guilds

`getGuilds` ranks them, 100 to a page, and `getGuild` has one with all its members:

```ts
const { standings } = await brawltome.getGuilds({ order: 'allTime' })

for (const { place, guild } of standings) {
  console.log(`#${place} ${guild.name}: ${guild.guildPoints} guild points`)
}

const { guild } = await brawltome.getGuild(1083041)

console.log(guild.name, guild.members.length, guild.places.xp)
```

`lastWeek` changes once a week, on Wednesday, and `averageElo` follows the ladder within the hour. The points of last week
are null on Wednesday until BrawlTome has counted them, so read those on Thursday. Guild points, those of `thisWeek` too, and XP
are read every 3 hours at the top and once a day for the others. A guild week starts on Thursday at 09:00 UTC. `seenAt` says when, and `membersSeenAt` when the members were.

## API

| Call | Returns |
| --- | --- |
| `createClient({ key, baseUrl?, fetch? })` | the client |
| `getPlayer(id)` | `{ season, player }`: their names, their main legend and their ranked standing in every mode |
| `getPlayers(ids)` | `{ season, players }` for 1 to 100 ids, in their order and as one request. Ids BrawlTome never saw are left out |
| `findPlayers(query)` | `{ season, players }`: up to 20 players by name, old name or id, best match first. `matchedName` is the old name that matched |
| `getHistory(id, { season?, since?, mode? })` | `{ season, ladders }`: rating changes, and when they played 1v1. `since` is an ISO time or a `Date`, `mode` is `1v1`, `2v2` or `solo2v2` |
| `getLadder(mode, { region? })` | `LadderAnswer`: how many players stand at each rating this season, and the share at it or higher. `region` is like `EU`, or `all` for every region together |
| `getLegendPlayers(legend, { region?, page? })` | `LegendPlayersAnswer`: the best players of a legend this season, 50 to a page. `legend` is its name or id |
| `getLegendPlaces(id)` | `PlayerLegendPlaces`: a player's place on the board of each of their legends, in their region and over all |
| `getGuilds({ order?, page?, perPage? })` | `GuildsAnswer`: the best guilds, up to 100 to a page. `order` is `thisWeek`, `lastWeek`, `allTime`, `xp` or `averageElo` |
| `getGuild(id)` | `{ guild }`: its points, its places and all its members |
| `uploadReplay(file, { fileName?, visibility? })` | the parse, usually `queued`. `file` is a `Blob`, `Uint8Array` (a Node `Buffer` too) or `ArrayBuffer`. A string in place of the options is the file name |
| `setVisibility(id, visibility)` | nothing, once the replay is `public` or `private` |
| `getParse(id)` | the parse: `queued`, `done`, `failed` or `expired` |
| `waitForParse(id, { intervalMs?, timeoutMs?, signal? })` | the parse once it's `done`, `failed` or `expired` |
| `getData(id)` | `ReplayData`: players and end-of-match stats |
| `getTimeline(id)` | `ReplayTimeline`: every step of the players and game objects |
| `getArt(id)` | `ReplayArt`: where the match's art is. The first call for a ranked or unranked match starts the drawing; `art` on its `done` parse is null while nobody asked for it |
| `getReplay(id)` | `Replay`: `parsing`, `drawing`, `ready` or `failed` |
| `waitForReplay(id, { intervalMs?, timeoutMs?, signal? })` | the replay once it's `ready` or `failed` |

`waitForParse` polls every 10 seconds by default. On `RATE_LIMITED` it waits `retryAfterSeconds` and goes on. It
rejects with a `TimeoutError` after `timeoutMs`, or with the signal's reason when `signal` aborts.

`ReplayArt` has a `state` of `queued`, `ready`, `none` or `failed`. Only `queued` is worth polling, every 5 s or
so: drawing takes 10 to 20 seconds, longer when busy. The
[reference](https://api.brawltome.app/docs/reference/replays#art) says what each state means.

The response types are generated from the [OpenAPI document](https://api.brawltome.app/docs/openapi.json). Version 1
only adds fields. The answers of the player calls are `PlayerAnswer`, `PlayersAnswer`, `FoundPlayersAnswer`,
`PlayerHistory` and `LadderAnswer`, `getLegendPlayers` answers a `LegendPlayersAnswer`, `getLegendPlaces` a
`PlayerLegendPlaces`, and the guild calls a `GuildsAnswer` and a `GuildAnswer`. The parts have names too:

| Type | Is |
| --- | --- |
| `Player` | the `player` of `getPlayer`, or one of the `players` of `getPlayers` |
| `FoundPlayer` | one of the `players` of `findPlayers`: a `Player` with `matchedName` |
| `RankedStanding` | `player.ranked.soloTwoVsTwo`, and what the next two have in common |
| `OneVsOneStanding` | `player.ranked.oneVsOne`, with the `rank` |
| `TeamStanding` | one of `player.ranked.twoVsTwo`, with the `partner` |
| `LadderHistory` | one of `history.ladders` |
| `RankedMode` | `ladder.mode`: `1v1`, `2v2` or `solo2v2` |
| `RatingPoint` | one of `ladder.points`, or `ladder.before` |
| `PlaySession` | one of `ladder.sessions` |
| `RegionLadder` | one of the `ladders` of `getLadder` |
| `LadderStep` | one of its `steps` |
| `LadderRegion` | the `region` `getLadder` takes |
| `LegendPlayer` | one of the `standings` of `getLegendPlayers` |
| `LegendPlace` | one of the `places` of `getLegendPlaces` |
| `LegendPlayersRegion` | the `region` `getLegendPlayers` takes |
| `GuildOrder` | the `order` `getGuilds` takes |
| `GuildStanding` | one of the `standings` of `getGuilds` |
| `Guild` | its `guild` |
| `GuildDetail` | the `guild` of `getGuild`: a `Guild` with its members and what it says about itself |
| `GuildMember` | one of its `members` |
| `ReplayVisibility` | `parse.visibility`: `public` or `private` |
| `ReplayMatch` | `data.match` |
| `ReplayMatchResult` | `data.match.result` |
| `ReplayPlayer` | one of `data.match.players` |
| `ReplayPlayerStats` | one of `data.stats` |
| `ReplayWeaponStats` | one of `data.stats[].weaponStats` |
| `ReplayEvent`, `ReplayEventType` | one of `timeline.events` or `data.timeline.events`, and its `type` |
| `ReplayEventOf<'ko'>` | one kind of event |
| `ReplayPlayerState` | one of `timeline.state` |
| `ReplayStage` | `timeline.stage` |
| `ReplayMotion` | one of `timeline.motion` |
| `ReplayHitboxRun` | one of `timeline.hitboxes` |
| `ReplayHurtbox` | one of `timeline.hurtboxes` |
| `ReplayLaunch` | one of `timeline.launches` |
| `ReplayCast` | one of `timeline.casts` |

## Errors

Every error the API answers with throws a `BrawltomeApiError`:

```ts
import { BrawltomeApiError } from '@brawltome/api-client'

try {
  await brawltome.uploadReplay(file)
} catch (error) {
  if (error instanceof BrawltomeApiError && error.code === 'DAILY_LIMIT') {
    console.log(`try again in ${error.retryAfterSeconds} s`)
  }
}
```

| Code | Status | When |
| --- | --- | --- |
| `UNAUTHORIZED`, `KEY_REVOKED` | 401 | the key is missing, wrong or revoked |
| `RATE_LIMITED` | 429 | too many requests; has `retryAfterSeconds` |
| `INVALID_REQUEST` | 400 | a call got a value it doesn't take; `message` says which and what it takes |
| `PLAYER_NOT_FOUND` | 404 | BrawlTome never saw a player with this id |
| `LEGEND_NOT_FOUND` | 404 | no legend has this name or id |
| `GUILD_NOT_FOUND` | 404 | BrawlTome never saw a guild with this id |
| `DAILY_LIMIT` | 429 | no uploads left today; has `retryAfterSeconds` |
| `TOO_MANY_PENDING` | 429 | 50 of your replays are still being read |
| `FILE_TOO_LARGE` | 413 | the file is over 2 MiB |
| `NOT_A_REPLAY` | 422 | the file isn't a Brawlhalla replay |
| `INVALID_ID` | 400 | the id isn't a replay id (a UUID) |
| `INVALID_VISIBILITY` | 400 | the visibility isn't `public` or `private` |
| `NOT_FOUND` | 404 | you have no replay with this id |
| `NOT_DONE` | 409 | the replay isn't done yet |
| `NO_TIMELINE` | 404 | no timeline was recorded, as in a custom room read by an older parser |
| `UNEXPECTED_RESPONSE` | any | an answer the API doesn't document, like a proxy's error page |

`status`, `message` and `data` are on the error too. Network failures throw what `fetch` throws.

## Limits

- 100 requests per 15 minutes\* and 100 uploads a day\*, all your keys together. Uploads reset at 00:00 UTC.
- At most 50 replays pending at once, and 2 MiB a file.
- Uploading a file again on the same day returns the same replay and doesn't count toward the daily limit.
- Replays are kept 30 days after the last read, and 90 days after somebody watched them. After that,
  `getParse`, `waitForParse`, `getReplay` and `waitForReplay` have the file parsed again, which counts as an upload.
  `getData`, `getTimeline` and `getArt` throw `NOT_DONE` until it is. Once BrawlTome no longer runs their patch, or while
  your daily limit is used up, the parse is `expired`.
- A custom room read before those had art is `expired` 7 days after its last upload. Upload the file again then.

\* Higher limits are possible, ask on [Discord](https://discord.gg/ft5CJyjkkS).

## License

MIT
