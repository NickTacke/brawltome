import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: { index: 'src/index.ts', internal: 'src/internal.ts', 'node/index': 'src/node/index.ts' },
  format: 'esm',
  platform: 'neutral',
  // the node entry's own, which no bundler for the browser gets to see
  deps: { neverBundle: [/^node:/] },
  target: 'es2022',
  dts: true,
  clean: true,
})
