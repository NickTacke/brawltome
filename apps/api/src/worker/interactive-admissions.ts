import type { PostgresRefreshOperations } from '@brawltome/queue'
import type { ActorAdmission } from '@brawltome/request-admission'

// settles player and clan refreshes whose request died before it finished admitting them. an admitted one still runs.
// the rest are rejected, because a reservation nobody settles blocks every later refresh of that player or clan
export async function reconcileInteractiveAdmissions(
  operations: Pick<
    PostgresRefreshOperations,
    'listAwaitingInteractiveRefreshes' | 'activateAdmittedInteractiveRefresh' | 'rejectExpiredInteractiveRefresh'
  >,
  actorAdmission: Pick<ActorAdmission, 'hasActorReservation'>,
): Promise<number> {
  let activated = 0

  for (const operationId of await operations.listAwaitingInteractiveRefreshes()) {
    if (!(await actorAdmission.hasActorReservation(operationId))) {
      await operations.rejectExpiredInteractiveRefresh(operationId)

      continue
    }

    if ((await operations.activateAdmittedInteractiveRefresh(operationId)) === 'transitioned') {
      activated++
    }
  }

  return activated
}
