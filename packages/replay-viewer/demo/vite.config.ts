import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// the demo page: bun run demo, then open http://127.0.0.1:3300
export default defineConfig({
  // the root tsconfig points @brawltome/replay-core at its source, so nothing has to be built first
  resolve: { tsconfigPaths: true },
  plugins: [viteReact()],
  server: {
    // the art store and the site answer brawltome.app alone, so the demo reads both from here instead of across
    // origins: /art is the store, /site the match page the demo looks a match's art up on
    proxy: {
      '/art': {
        target: 'https://art.brawltome.app',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/art/, ''),
      },
      '/site': {
        target: 'https://brawltome.app',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/site/, ''),
      },
    },
  },
})
