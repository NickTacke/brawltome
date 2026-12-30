import type { VisitLimiter } from '@brawltome/analytics'
import type { DesktopSignIn } from '@brawltome/desktop-sign-in'
import type { MiddlewareHandler } from 'hono'
import { answerRateLimited } from './limit-requests'
import type { DesktopEnvironment } from './require-desktop-version'

export type DesktopAccount = { accountId: string; tokenId: string; name: string }

export type SignedInEnvironment = {
  Variables: DesktopEnvironment['Variables'] & { desktopAccount: DesktopAccount }
}

export function requireDesktopToken(
  desktopSignIn: Pick<DesktopSignIn, 'authenticate'>,
): MiddlewareHandler<SignedInEnvironment> {
  return async (context, next) => {
    const authentication = await desktopSignIn.authenticate(readBearerToken(context.req.header('authorization')))

    if (authentication.status === 'signedOut') {
      return context.json({ error: 'signed_out' }, 401)
    }

    const { account, tokenId } = authentication

    context.set('desktopAccount', { accountId: account.id, tokenId, name: account.displayName })

    await next()
  }
}

function readBearerToken(authorization: string | undefined): string | null {
  const match = authorization?.match(/^Bearer (\S+)$/)

  return match?.[1] ?? null
}

// after requireDesktopToken, which says whose token it is
export function limitByToken(limiter: VisitLimiter): MiddlewareHandler<SignedInEnvironment> {
  return async (context, next) => {
    if (!limiter.allow(context.get('desktopAccount').tokenId)) {
      return answerRateLimited(context)
    }

    await next()
  }
}
