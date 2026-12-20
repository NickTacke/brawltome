import { timingSafeEqual } from 'node:crypto'
import { renderPrometheus } from '@brawltome/telemetry'
import { webTelemetry } from '@/lib/web-telemetry-registry'

function authorized(provided: string | null): boolean {
  const expected = process.env.METRICS_SCRAPE_SECRET

  if (!provided || !expected || provided.length !== expected.length) {
    return false
  }

  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
}

export async function GET(request: Request) {
  if (!authorized(request.headers.get('x-metrics-secret'))) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  return new Response(renderPrometheus(webTelemetry.metrics.snapshot()), {
    headers: {
      'content-type': 'text/plain; version=0.0.4; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}
