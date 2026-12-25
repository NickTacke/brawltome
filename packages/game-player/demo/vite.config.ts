import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// the demo page: serve the game files (demo/scripts/serve-files.ts), run bun run demo, then open http://127.0.0.1:3310
export default defineConfig({
  // the root tsconfig points @brawltome/replay-core at its source, so nothing has to be built first
  resolve: { tsconfigPaths: true },
  plugins: [viteReact()],
})
