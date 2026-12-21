import { fileURLToPath } from 'node:url'

export type PlayerScript = { path: string; code: string }

const entry = fileURLToPath(new URL('./client.tsx', import.meta.url))

// the address changes with the code, so a cached script never meets a page from another release
async function buildPlayerScript(): Promise<PlayerScript> {
  const build = await Bun.build({
    entrypoints: [entry],
    target: 'browser',
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  })

  const code = await build.outputs[0].text()

  return { path: `/docs/player/${Bun.hash(code).toString(36)}.js`, code }
}

let playerScript: Promise<PlayerScript> | undefined

// built from source once per process, as the pages are rendered: the API's image has no build step
export function loadPlayerScript(): Promise<PlayerScript> {
  playerScript ??= buildPlayerScript().catch((error: unknown) => {
    playerScript = undefined
    throw new Error("build the docs player's script", { cause: error })
  })

  return playerScript
}
