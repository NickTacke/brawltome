// writes the demo's replays to demo/public/<name>.replay.json.gz: getReplay's answer for real public ranked matches
// the sample key sent, with the stage, motion, hitboxes, hurtboxes, launches, casts and inputs the timeline
// carries, and each legend's picture from the site for their tile, which an answer has none of. the key is read from
// the file BRAWLTOME_KEY_FILE names, so it never sits on a command line:
// BRAWLTOME_KEY_FILE=~/.config/brawltome/replay-api-keys/brawltome-sample.key bun demo/scripts/fetch-fixture.ts
import { gzipSync } from 'node:zlib'
import { createClient } from '@brawltome/api-client'

// parse ids of the sample key: a 2v2 on Shadowscar Landing and a 1v1 on Small Fortress of Wolves
const fixtures = {
  doubles: '808d0785-e2d1-43f0-9ccd-c144dba154d0',
  duel: '61b102f0-78c0-4a2f-a51e-c71885c9bc5c',
}

const keyFile = process.env.BRAWLTOME_KEY_FILE

if (!keyFile) {
  throw new Error('fetch the demo fixtures: set BRAWLTOME_KEY_FILE to the sample key file')
}

const pictures = new URL('../../../../apps/site/public/images/legends/avatars/', import.meta.url)

// a data address, so the match needs no other host
async function pictureOf(legendName: string): Promise<string> {
  const picture = await Bun.file(new URL(`${legendName.toLowerCase()}.png`, pictures)).bytes()

  return `data:image/png;base64,${picture.toBase64()}`
}

const key = (await Bun.file(keyFile.replace(/^~/, process.env.HOME ?? '~')).text()).trim()
const brawltome = createClient({ key })

for (const [name, parseId] of Object.entries(fixtures)) {
  const replay = await brawltome.getReplay(parseId)

  if (replay.state !== 'ready') {
    throw new Error(`fetch the demo fixture ${name} (parse ${parseId}): it is ${replay.state}`)
  }

  const players = await Promise.all(
    replay.match.players.map(async (player) => ({ ...player, tilePictureUrl: await pictureOf(player.legendName) })),
  )

  const target = new URL(`../public/${name}.replay.json.gz`, import.meta.url)

  await Bun.write(target, gzipSync(JSON.stringify({ ...replay, match: { ...replay.match, players } })))
  console.log(`wrote ${target.pathname}`)
}
