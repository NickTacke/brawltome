import type { Telemetry } from '@brawltome/telemetry'
import { z } from 'zod'
import { failureMessageOf } from '../failure-message'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstileVerification = 'valid' | 'invalid' | 'unavailable'

export type TurnstileLogger = Pick<Telemetry['logger'], 'error'>

const siteverifyResponseSchema = z.object({ success: z.boolean().optional() })

export async function verifyTurnstileResult(
  token: string,
  remoteIp: string,
  logger: TurnstileLogger,
): Promise<TurnstileVerification> {
  const secret = process.env.TURNSTILE_SECRET_KEY

  if (!secret) {
    if (process.env.NODE_ENV !== 'production') {
      return 'valid'
    }

    logger.error('turnstile.secret_missing')

    return 'unavailable'
  }

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(3000),
      body: JSON.stringify({ secret, response: token, remoteip: remoteIp }),
    })

    if (!res.ok) {
      return 'unavailable'
    }

    const parsed = siteverifyResponseSchema.safeParse(await res.json())

    if (parsed.data?.success === true) {
      return 'valid'
    }

    if (parsed.data?.success === false) {
      return 'invalid'
    }

    return 'unavailable'
  } catch (error) {
    logger.error('turnstile.verification_failed', error, { failure: failureMessageOf(error) })

    return 'unavailable'
  }
}

export async function verifyTurnstile(token: string, remoteIp: string, logger: TurnstileLogger): Promise<boolean> {
  return (await verifyTurnstileResult(token, remoteIp, logger)) === 'valid'
}
