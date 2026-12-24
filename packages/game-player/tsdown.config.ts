import type { UserConfig } from 'tsdown'
import { defineConfig, Rolldown } from 'tsdown'

const workerStarter = /start-worker\.ts$/

async function workerCode(file: string): Promise<string> {
  const { output } = await Rolldown.build({
    input: file,
    platform: 'browser',
    resolve: { tsconfigFilename: '../../tsconfig.json' },
    write: false,
    output: { format: 'iife', minify: true },
  })

  if (output.length !== 1) {
    throw new Error(`the worker of ${file} has to be one file, and it is ${output.length}`)
  }

  return output[0].code
}

// a worker in a file of its own needs setup in every bundler, so its code goes into the package as text
const inlineWorker: Rolldown.Plugin = {
  name: 'inline-worker',
  load: {
    filter: { id: workerStarter },
    handler: async (id) => {
      const code = await workerCode(id.replace(workerStarter, 'game-worker.ts'))

      return `
        const code = ${JSON.stringify(code)}

        export function startWorker() {
          return new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
        }
      `
    },
  },
}

// the index leaves the component in its own file
const besideIndex: Rolldown.Plugin = {
  name: 'beside-index',
  resolveId: {
    filter: { id: /^\.\/GamePlayer$/ },
    handler: () => ({ id: './GamePlayer.js', external: true }),
  },
}

const shared = {
  // these are not published, so they ship inside this bundle rather than as dependencies nobody can install
  deps: { alwaysBundle: ['@brawltome/match-drawing', '@brawltome/replay-art'] },
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  // typescript writes no types for a source it finds through node_modules, so the drawing's are found by their path
  dts: { compilerOptions: { paths: { '@brawltome/match-drawing': ['../match-drawing/src/index.ts'] } } },
  clean: false,
} satisfies UserConfig

// 'use client' is for a whole file. only the component's has it, so a server can render the player and call the rest
// itself
export default defineConfig([
  { ...shared, entry: ['src/GamePlayer.tsx'], plugins: [inlineWorker], banner: { js: "'use client'" } },
  { ...shared, entry: ['src/index.ts'], plugins: [besideIndex] },
])
