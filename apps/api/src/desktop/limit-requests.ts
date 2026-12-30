import type { VisitLimiter } from '@brawltome/analytics'
import { networkOfAddress } from '@brawltome/analytics'
import type { Context, MiddlewareHandler } from 'hono'
import { readClientIp } from '../client-ip'
import type { DesktopEnvironment } from './require-desktop-version'

export function answerRateLimited(context: Context) {
  context.header('retry-after', '60')

  return context.json({ error: 'rate_limited' }, 429)
}

export function limitByAddress<Environment extends DesktopEnvironment>(
  limiter: VisitLimiter,
): MiddlewareHandler<Environment> {
  return async (context, next) => {
    const clientIp = readClientIp(context.req.raw.headers)

    if (!limiter.allow(networkOfAddress(clientIp))) {
      return answerRateLimited(context)
    }

    await next()
  }
}
