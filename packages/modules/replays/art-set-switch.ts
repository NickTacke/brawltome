import type { ReplaysDeps } from './model'

// a patch's match jobs are drawn from its sets only while its index is switched on. it is off for a new index, and an
// operator turns it on for one patch at a time once its predraw is done. off again, the next match jobs draw their
// players themselves in the format before the sets; art already stored stays as it is, in either format

// false when the patch has no set index to switch
export async function switchSetIndex(
  deps: Pick<ReplaysDeps, 'database'>,
  patch: string,
  isUsed: boolean,
): Promise<boolean> {
  const switched = await deps.database.sql`
    UPDATE replays.set_indexes SET is_used = ${isUsed}, updated_at = clock_timestamp() WHERE patch = ${patch}
  `

  return switched.count === 1
}
