import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const repositoryRoot = resolve(import.meta.dirname, '../..')

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: repositoryRoot,
  transpilePackages: ['@brawltome/telemetry'],
  typescript: {
    ignoreBuildErrors: true,
  },
  turbopack: {
    root: repositoryRoot,
  },
}

export default nextConfig
