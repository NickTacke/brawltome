```sh curl
curl https://api.brawltome.app/v1/players/58996266 \
  -H "Authorization: Bearer $BRAWLTOME_KEY"
```

```ts api-client
import { createClient } from '@brawltome/api-client'

// on your server, where the key lives
const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

const { player } = await brawltome.getPlayer(58996266)
```

```json Answer
{
  "season": 43,
  "player": {
    "brawlhallaId": 58996266,
    "name": "Sprite",
    "otherNames": ["spung", "rotten", "Seraph"],
    "mainLegend": { "id": 68, "name": "Ransom" },
    "ranked": {
      "oneVsOne": {
        "season": 43,
        "region": "US-E",
        "rating": 2453,
        "peakRating": 2461,
        "tier": "Diamond",
        "wins": 74,
        "games": 87,
        "seenAt": "2026-12-23T21:00:00.836Z",
        "rank": { "region": 5, "global": 10 }
      },
      "twoVsTwo": [
        {
          "partner": { "brawlhallaId": 2752696, "name": "Glue" },
          "season": 43,
          "region": "US-E",
          "rating": 2182,
          "peakRating": 2182,
          "tier": "Diamond",
          "wins": 32,
          "games": 48,
          "seenAt": "2026-12-22T07:45:23.054Z"
        }
      ],
      "soloTwoVsTwo": {
        "season": 43,
        "region": "US-E",
        "rating": 1827,
        "peakRating": 1827,
        "tier": "Platinum 3",
        "wins": 16,
        "games": 24,
        "seenAt": "2026-12-18T01:33:20.754Z"
      }
    }
  }
}
```
