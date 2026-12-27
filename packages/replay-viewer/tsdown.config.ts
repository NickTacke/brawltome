import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  // the drawing is not published, so it ships inside this bundle rather than as a dependency nobody can install
  deps: { alwaysBundle: ['@brawltome/match-drawing', '@brawltome/match-sound', '@brawltome/replay-art'] },
  // a server component can render the viewer, which only runs in the browser
  banner: { js: "'use client'" },
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  // typescript writes no types for a source it finds through node_modules, so the drawing's are found by their path
  dts: {
    compilerOptions: {
      paths: {
        '@brawltome/match-drawing': ['../match-drawing/src/index.ts'],
        '@brawltome/match-sound': ['../match-sound/src/index.ts'],
      },
    },
  },
  clean: true,
})
