## Client

```ts
createClient({ key }) // the client all calls are on
createClient({ key, baseUrl }) // another address for the API
createClient({ key, fetch }) // your own `fetch`
```

## Players

```ts
getPlayer(id) // their names, and their standing in every mode
getPlayers([id, otherId]) // up to 100 players in one request
findPlayers('spung') // by name, old name or id, best match first
getHistory(id) // this season's rating changes, on every ladder
getHistory(id, { season, since, mode }) // another season, from a time on, or one mode
getLadder('1v1') // how many players stand at each rating, in every region
getLadder('1v1', { region: 'EU' }) // one region, or `all` of them together
```

## Legends

```ts
getLegendPlayers('ada') // the best players of a legend this season, by its name or id
getLegendPlayers('ada', { region: 'EU', page: 2 }) // of one region, 50 players to a page
getLegendPlaces(id) // a player's place among the best of each of their legends
```

## Guilds

```ts
getGuilds() // the best guilds of last week, 100 to a page
getGuilds({ order: 'allTime' }) // by all guild points, or `thisWeek`, `xp` or `averageElo`
getGuilds({ page: 2, perPage: 50 }) // the next ones, or fewer at a time
getGuild(id) // one guild with all its members
```

## Upload

```ts
uploadReplay(file) // send a `Blob` or bytes, and get the parse
uploadReplay(file, { visibility: 'private' }) // the same, kept off BrawlTome
setVisibility(id, 'public') // show it on BrawlTome after all, or hide it
getParse(id) // how far it is
waitForParse(id, options) // the parse, once it is done, failed or expired
```

## Read

```ts
getData(id) // the players, the result and the stats
getTimeline(id) // every step of the match
getArt(id) // where the match's art is
```

## Show

```ts
getReplay(id) // all the viewer needs, in one answer
waitForReplay(id, options) // the same, once it is ready or failed
```

## While waiting

```ts
const options = {
  intervalMs: 10_000, // how often it asks, 10 seconds if left out
  timeoutMs: 300_000, // when it throws a `TimeoutError`, never if left out
  signal: request.signal, // stops when this aborts
}
```

## Why a replay failed

```ts
'parse-failed' // the file couldn't be read
'patch-not-supported' // from before patch 8.03, or too new for the parser yet
'no-art' // it isn't drawn, as in a custom room read before those had art
'no-timeline' // none was recorded, as in a custom room read by an older parser
'art-failed' // drawing the match failed
'expired' // deleted; upload the file again, unless its patch is gone or your daily limit is used up
```

---

## Parse status

```ts
'queued' // waiting, or being read
'done' // the match is there
'failed' // `failure` says why
'expired' // the data was deleted
```

## Error

```ts
error.code // one of the codes below
error.status // the HTTP status
error.message // what went wrong, in words
error.retryAfterSeconds // how long to wait after a rate or daily limit
error.data // what else the API said
```

## Error codes

```ts
'UNAUTHORIZED' // 401, the key is missing or wrong
'KEY_REVOKED' // 401, the key was revoked
'RATE_LIMITED' // 429, too many requests; a `waitFor` call sits it out
'INVALID_REQUEST' // 400, a call got a value it doesn't take
'PLAYER_NOT_FOUND' // 404, we never saw a player with this id
'LEGEND_NOT_FOUND' // 404, no legend has this name or id
'GUILD_NOT_FOUND' // 404, we never saw a guild with this id
'DAILY_LIMIT' // 429, no uploads left today
'TOO_MANY_PENDING' // 429, 50 of your replays are still being read
'FILE_TOO_LARGE' // 413, the file is over 2 MiB
'NOT_A_REPLAY' // 422, the file isn't a Brawlhalla replay
'INVALID_ID' // 400, the id isn't a replay id
'INVALID_VISIBILITY' // 400, it isn't `public` or `private`
'NOT_FOUND' // 404, you have no replay with this id
'NOT_DONE' // 409, the replay isn't done yet
'NO_TIMELINE' // 404, none was recorded, as in a custom room read by an older parser
'UNEXPECTED_RESPONSE' // an answer that isn't the API's own
```
