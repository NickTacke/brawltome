import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  // the player is not published, so it ships inside this bundle rather than as a dependency nobody can install
  deps: { alwaysBundle: ['@brawltome/replay-art'] },
  // a server component can render the viewer, which only runs in the browser
  banner: { js: "'use client'" },
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  dts: true,
  clean: true,
})
