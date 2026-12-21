import type { Telemetry } from '@brawltome/telemetry'
import { z } from 'zod'
import { failureMessageOf } from '../failure-message'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstileVerification = 'valid' | 'invalid' | 'unavailable'

export type TurnstileLogger = Pick<Telemetry['logger'], 'error'>

const siteverifyResponseSchema = z.object({ success: z.boolean().optional() })

// a null secret only comes from local config, production refuses to start without one
export async function verifyTurnstileResult(
  token: string,
  remoteIp: string,
  options: { secret: string | null; logger: TurnstileLogger },
): Promise<TurnstileVerification> {
  const { secret, logger } = options

  if (secret === null) {
    return 'valid'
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
