import type { ActorAdmission, ActorAdmissionResult, AdmissionActor } from '@brawltome/request-admission'

export type AdmittableRequester = { admit(reservationKey: string): Promise<ActorAdmissionResult> }

// the actor a refresh charges, bound to request admission
export function admittableRequester(
  admission: Pick<ActorAdmission, 'admitActor'>,
  actor: AdmissionActor,
): AdmittableRequester {
  return { admit: (reservationKey) => admission.admitActor(actor, reservationKey) }
}
