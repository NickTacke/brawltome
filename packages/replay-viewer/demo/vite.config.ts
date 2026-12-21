import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { gunzipSync } from 'node:zlib'
import viteReact from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

const fixtures = new Set(['doubles', 'duel'])

function send(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(body))
}

async function answerReplay(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://demo')
  const name = url.pathname.slice(1)

  if (name === 'broken') {
    send(response, 500, { error: 'broken on purpose' })

    return
  }

  if (!fixtures.has(name)) {
    send(response, 404, { error: 'no such replay' })

    return
  }

  const file = await readFile(new URL(`./public/${name}.replay.json.gz`, import.meta.url))
  const replay: unknown = JSON.parse(gunzipSync(file).toString('utf8'))
  const readyAtMs = Number(url.searchParams.get('readyAt') ?? 0)

  if (Date.now() < readyAtMs && typeof replay === 'object' && replay !== null && 'id' in replay && 'match' in replay) {
    send(response, 200, { state: 'drawing', id: replay.id, match: replay.match })

    return
  }

  send(response, 200, replay)
}

// /replay/<name> stands in for a partner's route: it answers what getReplay would, from the fixtures in public/.
// ?readyAt=<epoch ms> answers drawing until then, /replay/broken fails and any other name isn't found
function replayRoute(): Plugin {
  return {
    name: 'demo-replay-route',
    configureServer(server) {
      server.middlewares.use('/replay', (request, response) => {
        void answerReplay(request, response)
      })
    },
  }
}

// the demo page: bun run demo, then open http://127.0.0.1:3300
export default defineConfig({
  // the root tsconfig points @brawltome/replay-core at its source, so nothing has to be built first
  resolve: { tsconfigPaths: true },
  plugins: [viteReact(), replayRoute()],
})
