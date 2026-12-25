import { timingSafeEqual } from 'node:crypto'
import type { Telemetry } from '@brawltome/telemetry'
import { renderPrometheus } from '@brawltome/telemetry'

function authorized(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) {
    return false
  }

  const providedBytes = Buffer.from(provided)
  const expectedBytes = Buffer.from(expected)

  return providedBytes.length === expectedBytes.length && timingSafeEqual(providedBytes, expectedBytes)
}

export function startDiscordMetricsServer(options: {
  telemetry: Telemetry
  port: number
  secret: string | undefined
  readiness?: () => boolean
  serve?: typeof Bun.serve
}): ReturnType<typeof Bun.serve> | undefined {
  try {
    return (options.serve ?? Bun.serve)({
      port: options.port,
      fetch(request) {
        const url = new URL(request.url)

        if (url.pathname === '/health/live') {
          return Response.json({ status: 'live' })
        }

        if (url.pathname === '/health/ready') {
          return options.readiness?.()
            ? Response.json({ status: 'ready' })
            : Response.json({ status: 'unready', reason: 'discord_not_ready' }, { status: 503 })
        }

        if (url.pathname !== '/metrics') {
          return new Response('not found', { status: 404 })
        }

        if (!authorized(request.headers.get('x-metrics-secret'), options.secret)) {
          return Response.json({ error: 'unauthorized' }, { status: 401 })
        }

        return new Response(renderPrometheus(options.telemetry.metrics.snapshot()), {
          headers: {
            'content-type': 'text/plain; version=0.0.4; charset=utf-8',
            'cache-control': 'no-store',
          },
        })
      },
    })
  } catch (error) {
    options.telemetry.logger.error('discord.metrics.startup_failed', error)

    return undefined
  }
}
