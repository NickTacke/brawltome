import { settleAllMatchTimes } from './match-times'
import type { ReplaysDeps } from './model'
import type { PatchNotes } from './patch-releases'
import { listUndatedPatches, notePatchReleases } from './patch-releases'

// learns when new patches came out, and settles again when each match was played: a release ends the period of the
// patch before it. that also covers the matches an older release stored during a deploy

export type PatchReleaseDeps = Pick<ReplaysDeps, 'database' | 'logger'> & {
  readPatchNotes: () => Promise<PatchNotes[]>
}

// not awaited by the claim that starts it, as the worker gives up on a slow answer
export function startPatchReleaseUpkeep(deps: PatchReleaseDeps): void {
  settlePatchesIfDue(deps, new Date()).catch((error: unknown) => {
    deps.logger.error('replays.patch_releases.failed', error)
  })
}

// at most once an hour
export async function settlePatchesIfDue(deps: PatchReleaseDeps, now: Date): Promise<void> {
  const due = await deps.database.sql`
    UPDATE replays.maintenance SET last_run_at = ${now}
    WHERE name = 'patch-releases' AND last_run_at <= ${now}::timestamptz - interval '1 hour'
  `

  if (due.count === 1) {
    await settlePatches(deps)
  }
}

async function settlePatches(deps: PatchReleaseDeps): Promise<void> {
  const { sql } = deps.database

  try {
    await notePatchReleases(sql, await deps.readPatchNotes())
  } catch (error) {
    deps.logger.error('replays.patch_releases.unread', error)
  }

  const undated = await listUndatedPatches(sql)

  if (undated.length > 0) {
    deps.logger.error('replays.patch_releases.undated', undefined, { patches: undated.join(', ') })
  }

  await settleAllMatchTimes(sql)
}
