```sh curl
curl https://api.brawltome.app/v1/replay-api/parses \
  -H "Authorization: Bearer $BRAWLTOME_KEY" \
  -F file=@match.replay
```

```ts api-client
import { readFile } from 'node:fs/promises'
import { createClient } from '@brawltome/api-client'

// on your server, where the key lives
const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

const parse = await brawltome.uploadReplay(await readFile('match.replay'), 'match.replay')
```

```json Answer
{
  "id": "0b9c6a52-5d0e-4c36-9d0b-7f0f3a1e8c11",
  "status": "queued",
  "patch": null,
  "build": null,
  "isReliable": null,
  "failure": null,
  "art": null
}
```
