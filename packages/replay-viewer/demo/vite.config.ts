import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// the demo page: bun run demo, then open http://127.0.0.1:3300
export default defineConfig({
  // the root tsconfig points @brawltome/replay-core at its source, so nothing has to be built first
  resolve: { tsconfigPaths: true },
  plugins: [viteReact()],
  server: {
    // the art store answers brawltome.app alone, so the demo reads it from here instead of across origins
    proxy: {
      '/art': {
        target: 'https://art.brawltome.app',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/art/, ''),
      },
    },
  },
})
