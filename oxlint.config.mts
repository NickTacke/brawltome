import cloudflare from '@cloudflare/oxlint-config'
import { defineConfig } from 'oxlint'

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    '**/dist/**',
    '**/target/**',
    '**/.next/**',
    '**/out/**',
    '**/.tanstack/**',
    'research/**',
    'packages/game-data/src/generated/**',
    'packages/contracts/openapi/**',
    'apps/web/next-env.d.ts',
    'apps/site/src/routeTree.gen.ts',
    'apps/desktop/app/gen/**',
  ],
  options: {
    // typecheck runs on its own in CI with bun check
    typeCheck: false,
  },
})
