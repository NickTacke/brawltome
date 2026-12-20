import { resolve } from 'node:path'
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
