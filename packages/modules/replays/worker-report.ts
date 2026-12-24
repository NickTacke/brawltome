import type { Sql, TransactionSql } from '@brawltome/foundation'
import { queueArtForFormat, queueFirstPatchArt } from './art-queue'
import { comparePatchesNewestFirst } from './domain/patches'
import type { ReplaysDeps, WorkerReport } from './model'

// a build never seen before queues a re-parse of every match whose file and line are kept; with an art bucket, a new
// patch queues its warm and predraw jobs and a new art format re-exports the matches drawn in another
export async function noteWorkerReport(
  deps: Pick<ReplaysDeps, 'database' | 'artStore'>,
  report: WorkerReport,
): Promise<void> {
  const sql = deps.database.sql

  await notePatches(sql, [...report.patches, ...(report.libraryPatches ?? [])])

  if (deps.artStore) {
    // only for patches with a process running: a patch from the library has too few matches for a whole patch's art, so
    // each of its matches is drawn by itself. decided from the art jobs, not from worker_reports, which holds patches
    // reported before there was art
    for (const patch of report.patches) {
      await queueFirstPatchArt(sql, 'warm', patch)
    }

    await queueNewestPredraw(sql, report)

    if (report.artFormat !== null) {
      await noteArtFormat(sql, report.artFormat)
    }
  }

  await noteBuild(sql, report.build)
}

// only for the newest patch, as an older one has too few matches left to come. a worker that draws no sets reports no
// format for them
async function queueNewestPredraw(sql: Sql, report: WorkerReport): Promise<void> {
  const [newestPatch] = [...report.patches].sort(comparePatchesNewestFirst)

  if (newestPatch && report.setFormat) {
    await queueFirstPatchArt(sql, 'predraw', newestPatch)
  }
}

// in order, so two claims at once lock the rows alike. the worker claims every two seconds and files are kept by the
// day, so a row is written at most once a minute
async function notePatches(sql: Sql, patches: string[]): Promise<void> {
  await sql`
    INSERT INTO replays.worker_reports (patch)
    SELECT DISTINCT patch FROM unnest(${patches}::text[]) AS reported (patch) ORDER BY patch
    ON CONFLICT (patch) DO UPDATE SET last_reported_at = clock_timestamp()
      WHERE worker_reports.last_reported_at < clock_timestamp() - interval '1 minute'
  `
}

// one transaction, so a format is only recorded once its matches are queued, and a failed re-queue runs again on
// the next report
async function noteArtFormat(sql: Sql, format: number): Promise<void> {
  await sql.begin(async (transaction) => {
    const inserted = await transaction`
      INSERT INTO replays.art_formats (format) VALUES (${format}) ON CONFLICT DO NOTHING
    `

    if (inserted.count === 1) {
      await queueArtForFormat(transaction, format)
    }
  })
}

// one transaction, so a build is only recorded once its re-parses are queued
async function noteBuild(sql: Sql, build: string): Promise<void> {
  await sql.begin(async (transaction) => {
    const inserted = await transaction`
      INSERT INTO replays.builds (build) VALUES (${build}) ON CONFLICT DO NOTHING
    `

    if (inserted.count === 1) {
      await queueReparses(transaction, build)
    }
  })
}

// patch by patch, as the worker loads a game anew for each change of old patch, and jobs go in the order they came
async function queueReparses(transaction: TransactionSql, build: string): Promise<void> {
  await transaction`
    INSERT INTO replays.jobs (digest, kind)
    SELECT match.digest, 'reparse'
    FROM replays.matches AS match
    JOIN replays.replay_files AS file ON file.digest = match.digest
    WHERE file.deleted_at IS NULL AND match.build <> ${build} AND match.timeline_key IS NOT NULL
    ORDER BY file.patch, file.digest
    ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}
