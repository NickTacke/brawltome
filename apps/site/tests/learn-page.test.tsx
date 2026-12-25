import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { LearnPage } from '../src/components/learn/LearnPage'
import { StringLine } from '../src/components/learn/StringLine'
import { createLearnLoader } from '../src/server/load-learn'

const combos = [
  { id: 'hammer-one', weapon: 'Hammer', inputs: ['dlight', 'slight'], trueAt: [0, 60] },
  { id: 'sword-one', weapon: 'Sword', inputs: ['dlight', 'sair'], trueAt: [0] },
  { id: 'sword-two', weapon: 'Sword', inputs: ['dlight', 'dair'], trueAt: [0] },
]

async function withFiles<Result>(
  answer: () => Response | Promise<Response>,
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

  test('has the combos the address lists, and none while it fails', async () => {
    const listed = await withFiles(
      () => Response.json(combos),
      async (gameUrl) => ({ gameUrl, learn: await createLearnLoader(gameUrl)() }),
    )

    expect(listed.learn).toEqual({ gameUrl: listed.gameUrl, combos })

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

  test('shows a section for each weapon, and one to train in', () => {
    const page = renderToStaticMarkup(<LearnPage gameUrl="http://game.test/" combos={combos} />)
    const titles = [...page.matchAll(/<h2[^>]*>([^<]+)/g)].map(([, title]) => title)

    expect(titles).toEqual(['Hammer', 'Sword', 'Training'])
    expect(page.match(/<canvas/g)).toHaveLength(4)
  })
})

test('a string says where they were free', () => {
  const at = { at: 0, lastAt: 0 }

  const hits = [
    { ...at, move: 'dlight', isTrue: true, freeSteps: 0 },
    { ...at, at: 9, move: 'sair', isTrue: false, freeSteps: 5 },
  ]

  const text = renderToStaticMarkup(<StringLine string={{ hits, damage: 28, totalDamage: 128 }} />).replaceAll(
    /<[^>]+>/g,
    '',
  )

  expect(text).toBe('dlight → sair (free for 5 frames)28 damage, up to 128%')
})
