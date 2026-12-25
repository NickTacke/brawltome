import type { Sql, TransactionSql } from '@brawltome/foundation'
import { comparePatchesNewestFirst } from './domain/patches'

// when each patch came out, and from that the time its matches were played in

const dayMs = 24 * 60 * 60 * 1000

// the notes of a patch came out up to five days before it, over the 45 patches from 8.00 to 11.02, and never after
const NOTES_AHEAD_DAYS = 7

// a patch came out between these two; null where nothing says
export type PatchRelease = { patch: string; earliest: Date | null; latest: Date | null }

// null where it is open: the current patch has no end yet
export type PatchPeriod = { from: Date | null; until: Date | null }

// a patch's period starts with its own release or, when that isn't known, the last one before it that is, and ends with
// the first one after it. so a patch nobody knows the date of still never counts as newer than the ones after it
export function periodOf(patch: string, releases: PatchRelease[]): PatchPeriod {
  const isNewer = (release: PatchRelease) => comparePatchesNewestFirst(release.patch, patch) < 0
  const own = releases.find((release) => release.patch === patch && release.earliest !== null)
  const starts = releases.filter((release) => !isNewer(release)).map((release) => release.earliest)
  const ends = releases.filter(isNewer).map((release) => release.latest)

  return { from: own?.earliest ?? timesOf(starts).at(-1) ?? null, until: timesOf(ends)[0] ?? null }
}

function timesOf(dates: Array<Date | null>): Date[] {
  return dates.filter((date) => date !== null).toSorted((left, right) => left.getTime() - right.getTime())
}

// a release day counts in full for the patch before it too. the worker can only run a patch that is out, so its first
// report is an end as well, for a patch whose notes were never found
export async function readPatchReleases(sql: Sql | TransactionSql): Promise<PatchRelease[]> {
  return sql<PatchRelease[]>`
    SELECT patch, earliest_on::timestamp AT TIME ZONE 'UTC' AS earliest,
      (latest_on + 1)::timestamp AT TIME ZONE 'UTC' AS latest
    FROM replays.patch_releases
    UNION ALL
    SELECT patch, NULL, first_reported_at FROM replays.worker_reports
  `
}

export type PatchNotes = { patch: string; postedAt: Date }

// every patch from 8.00 on was one step after the last; a few more still pass, for when notes were missed
const STEPS_AHEAD = 3

// a post can name a number that is no patch of the game: `PS4 Patch 1.05`, a price or a date
function mayFollow(patch: string, newest: string): boolean {
  const [major = 0, minor = 0] = patch.split('.').map(Number)
  const [newestMajor = 0, newestMinor = 0] = newest.split('.').map(Number)

  if (major === newestMajor) {
    return minor > newestMinor && minor <= newestMinor + STEPS_AHEAD
  }

  return major === newestMajor + 1 && minor < STEPS_AHEAD
}

// the first notes of a patch count; a release that is known already stays as it is
export async function notePatchReleases(sql: Sql, notes: PatchNotes[]): Promise<void> {
  const oldestFirst = notes.toSorted((left, right) => left.postedAt.getTime() - right.postedAt.getTime())
  const known = await sql<Array<{ patch: string }>>`SELECT patch FROM replays.patch_releases`
  let [newest] = known.map((release) => release.patch).toSorted(comparePatchesNewestFirst)

  for (const { patch, postedAt } of oldestFirst) {
    if (newest && !mayFollow(patch, newest)) {
      continue
    }

    newest = patch

    const latest = new Date(postedAt.getTime() + NOTES_AHEAD_DAYS * dayMs)

    await sql`
      INSERT INTO replays.patch_releases (patch, earliest_on, latest_on)
      VALUES (${patch}, ${utcDay(postedAt)}::text::date, ${utcDay(latest)}::text::date)
      ON CONFLICT (patch) DO NOTHING
    `
  }
}

function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10)
}

export async function listUndatedPatches(sql: Sql): Promise<string[]> {
  const undated = await sql<Array<{ patch: string }>>`
    SELECT patch FROM replays.worker_reports
    WHERE patch NOT IN (SELECT patch FROM replays.patch_releases)
    ORDER BY patch
  `

  return undated.map((report) => report.patch)
}
