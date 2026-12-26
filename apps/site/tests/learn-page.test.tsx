import { describe, expect, test } from 'bun:test'
import { createLearnLoader } from '../src/server/load-learn'

const combos = [{ id: 'sword-one', weapon: 'Sword', inputs: ['dlight', 'sair'], trueAt: [0, 150] }]
const counted = { weapon: 'Sword', inputs: ['dlight', 'sair'], damage: 20, landed: 3, noTime: 2, players: 2 }
const weapons = [{ weapon: 'Sword', matches: 80, followUps: 900, noTime: 300 }]

const list = {
  matches: 145,
  weapons,
  entries: [
    { ...counted, id: 'sword-one', isPlayable: true },
    { ...counted, id: 'sword-gone', isPlayable: true },
    { ...counted, id: 'sword-watched', isPlayable: false },
  ],
}

async function withFiles<Result>(
  answer: (request: Request) => Response | Promise<Response>,
  load: (address: string) => Promise<Result>,
): Promise<Result> {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: answer })

  try {
    return await load(server.url.href)
  } finally {
    await server.stop(true)
  }
}

describe('the learn page', () => {
  test('is not there without an address for the game', async () => {
    expect(await createLearnLoader(undefined)()).toBeNull()
    expect(await createLearnLoader('')()).toBeNull()
  })

  test('has the codex of the address, without a combo the game does not have, and none while it fails', async () => {
    const listed = await withFiles(
      ({ url }) => Response.json(url.endsWith('/codex/list.json') ? list : combos),
      async (gameUrl) => ({ gameUrl, learn: await createLearnLoader(gameUrl)() }),
    )

    expect(listed.learn).toEqual({
      gameUrl: listed.gameUrl,
      codex: {
        matches: 145,
        weapons,
        entries: [
          { ...counted, id: 'sword-one', isPlayable: true, trueAt: [0, 150] },
          { ...counted, id: 'sword-watched', isPlayable: false, trueAt: [] },
        ],
      },
    })

    const failed = await withFiles(
      () => new Response(null, { status: 500 }),
      (gameUrl) => createLearnLoader(gameUrl)(),
    )

    expect(failed).toBeNull()
  })

  test('does not wait long for an address that never answers', async () => {
    const silent = await withFiles(
      () => new Promise<Response>(() => {}),
      (gameUrl) => createLearnLoader(gameUrl, 20)(),
    )

    expect(silent).toBeNull()
  })
})
