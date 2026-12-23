```sh curl
curl https://api.brawltome.app/v1/players/32113409 \
  -H "Authorization: Bearer $BRAWLTOME_KEY"
```

```ts api-client
import { createClient } from '@brawltome/api-client'

// on your server, where the key lives
const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

const { player } = await brawltome.getPlayer(32113409)
```

```json Answer
{
  "season": 43,
  "player": {
    "brawlhallaId": 32113409,
    "name": "Jakeyy",
    "otherNames": ["jakey"],
    "ranked": {
      "oneVsOne": {
        "season": 43,
        "region": "EU",
        "rating": 2423,
        "peakRating": 2423,
        "tier": "Diamond",
        "wins": 40,
        "games": 46,
        "seenAt": "2026-12-23T16:43:20.000Z",
        "rank": { "region": 16, "global": 41 }
      },
      "twoVsTwo": [
        {
          "partner": { "brawlhallaId": 56015955, "name": "jurgydurgy" },
          "season": 43,
          "region": "EU",
          "rating": 2143,
          "peakRating": 2160,
          "tier": "Diamond",
          "wins": 49,
          "games": 84,
          "seenAt": "2026-12-23T17:15:10.000Z"
        }
      ],
      "soloTwoVsTwo": null
    }
  }
}
```
