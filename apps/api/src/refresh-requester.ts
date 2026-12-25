import type { RefreshOutcomeContract } from '@brawltome/contracts'
import type { ActorAdmission, ActorAdmissionResult, AdmissionActor } from '@brawltome/request-admission'
import type { TurnstileVerification } from './auth/turnstile'

export const temporarilyUnavailable = {
  outcome: 'temporarilyUnavailable' as const,
  retry: { kind: 'after' as const, afterSeconds: 30 },
}

const verificationRequired = { outcome: 'verificationRequired' as const, retry: { kind: 'verify' as const } }

export type AdmittableRequester = { admit(reservationKey: string): Promise<ActorAdmissionResult> }

// the actor a refresh charges, bound to request admission
export function admittableRequester(
  admission: Pick<ActorAdmission, 'admitActor'>,
  actor: AdmissionActor,
): AdmittableRequester {
  return { admit: (reservationKey) => admission.admitActor(actor, reservationKey) }
}

export type RefreshVisitor = {
  requestAdmission: ActorAdmission
  // whether the visitor passed the challenge before, and how to remember that they just did
  refreshTrust: { trusted: boolean; grant(): void }
  verifyRefreshChallenge(token: string, remoteIp: string): Promise<TurnstileVerification>
  clientIp: string
}

// who a refresh from the site or from Discord is charged to; a visitor on the site has to pass the challenge first
export async function resolveRequester(
  visitor: RefreshVisitor,
  turnstileToken: string | undefined,
  discordUserId: string | undefined,
): Promise<AdmittableRequester | { refusal: RefreshOutcomeContract }> {
  if (discordUserId) {
    return admittableRequester(visitor.requestAdmission, { kind: 'discord', discordUserId })
  }

  if (!visitor.refreshTrust.trusted) {
    if (!turnstileToken) {
      return { refusal: verificationRequired }
    }

    const verification = await visitor.verifyRefreshChallenge(turnstileToken, visitor.clientIp)

    if (verification === 'unavailable') {
      return { refusal: temporarilyUnavailable }
    }

    if (verification === 'invalid') {
      return { refusal: verificationRequired }
    }

    visitor.refreshTrust.grant()
  }

  return admittableRequester(visitor.requestAdmission, { kind: 'verified-anonymous', ip: visitor.clientIp })
}
