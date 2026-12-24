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

export default defineConfig({
  entry: ['src/index.ts'],
  // these are not published, so they ship inside this bundle rather than as dependencies nobody can install
  deps: { alwaysBundle: ['@brawltome/replay-drawing', '@brawltome/replay-art'] },
  plugins: [inlineWorker],
  // a server component can render the player, which only runs in the browser
  banner: { js: "'use client'" },
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  // typescript writes no types for a source it finds through node_modules, so the drawing's are found by their path
  dts: { compilerOptions: { paths: { '@brawltome/replay-drawing': ['../replay-drawing/src/index.ts'] } } },
  clean: true,
})
