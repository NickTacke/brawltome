import type { AdmittableRequester } from '@brawltome/player'
import type { ActorAdmission, AdmissionActor } from '@brawltome/request-admission'

// the actor a player refresh charges, bound to request admission
export function admittableRequester(
  admission: Pick<ActorAdmission, 'admitActor'>,
  actor: AdmissionActor,
): AdmittableRequester {
  return { admit: (reservationKey) => admission.admitActor(actor, reservationKey) }
}
