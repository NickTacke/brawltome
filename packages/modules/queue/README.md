# Queue

Runs background work out of Postgres. It leases jobs to the worker, retries them, runs schedules, and keeps what keeps
failing as dead letters. It doesn't know what a job does: each job lives in the module it belongs to.

Table, metric and failure names still use the old wording, as do the two `pg_notify` channels
(`refresh_operations_wakeup` and `refresh_operations_player_refresh_settled`). A trigger in this module's migrations
sends the second one when a player refresh settles, but the player module owns its payload and listener. Migration ids
keep their `refresh-operations/` prefix for good, because every migrated database has them on record. New migrations in
this module use that prefix too. It doesn't have to match the module's name. A migration from another module that names
`queue.` needs `requires: ['refresh-operations/0032']`, so it runs after the rename on an empty database.

## What it owns

The `queue` schema. The tables are described in `db/tables.ts`:

- `operations`: one row per job, with its kind, payload, status and lease
- `attempts`: one row per run of a job
- `dead_letter_actions`: who replayed or discarded a dead letter, and why
- `schedules` and `schedule_occurrences`: recurring work and the runs it has created
- `admission_policy` and `admission_classes`: the concurrency limits and each class's credit
- `interactive_refresh_effects`: which sections of an interactive refresh have committed

The migrations in `migrations/` own the defaults, indexes and triggers. Effect tables for a kind belong to the module
that owns the job, not to this schema.

## Layout

- `domain/`: rules with no database code, like which class runs next, and what a failure turns into
- `db/`: `tables.ts` and one file per use case, for example `accept-operation.ts` and `claim-operation.ts`.
  `postgres-queue.ts` and `postgres-dead-letters.ts` bind them to a database.
- `jobs/`: what a job is (`job-definition.ts`), finding one by kind (`job-registry.ts`), and running one
  (`run-one-job.ts`, `run-sections.ts`)
- `lease-fences.ts`: checks that run inside another module's transaction, so its write only commits while the lease
  is held. `acquireActiveLeaseInTransaction` is `acquireActiveLease` for a module that writes through drizzle
- `model.ts`: the types other modules share
- `operator-auth.ts`: the token check for the dead-letter CLI
- `testing.ts`: helpers for tests, exported as `@brawltome/queue/testing`

## Public surface

Everything other packages may import is exported from `index.ts`:

- `queueModule`: the module object (name and migrations)
- `createPostgresRefreshOperations`: the queue bound to a database, for the API and the worker. It takes the app's
  job contracts. Its telemetry reports a dead-letter series for each kind, and schedules follow each kind's contract
- `createPostgresDeadLetterOperations` and `authenticateDeadLetterOperator`: for the dead-letter CLI, with the
  `DeadLetterHooks` types the owners fill in. An owner's describer lists its effect rows by name, and an inspection
  passes them on unread in `ownerEffects`, next to the queue's own `interactiveEffects`. The app decides how the CLI
  prints them, so a new field name also goes into the layout in `apps/api/src/dead-letter-hooks.ts`
- `defineJob`, `JobContract`, `JobDefinition`, `Lease` and `JobTools`: for writing a job
- `markAdmissionFailures` and `SourceAdmissionFailedError`: for a job that goes on when a source call fails, so it
  doesn't take a failed admission for one
- `createJobRegistry` and `runOneJob`: for the worker's dispatch
- `runSections` and `waitForRenewal`: pieces a job can use to run
- `JobLeaseLostError`, `SourceAdmissionLimitedError`: to steer what happens when a job fails
- `readPayloadObject`, `isIntegerBetween`, `isOneOf` and the other payload helpers: for a job's `parsePayload`
- `acceptOperation`, `reserveForAdmission`, `activateReserved`, `activateAdmitted`, `rejectReserved`, `rejectExpired`,
  `rewritePendingOperation`: for writing work
- `findActiveOperation`, `findActiveOperationDetails`, `countActive`, `readAttemptHistory`: for reading it
- `findPrunedOperations`: which operations are gone, for an owner that keeps rows per operation in its own tables
- `reconcileFixedSchedule`, `reconcileResourceSchedules`, `disableFixedSchedule`: for the module that owns the job,
  with `FixedSchedule<Payload>`, the shape an owner builds its schedule types on
- `succeededRetention`: the retention windows of the worker's jobs, for the retention planner
- the fences from `lease-fences.ts`
- `model.ts`, re-exported whole

## How a job runs

1. Something writes an operation with `acceptOperation` or `reserveForAdmission`. The write runs the job's
   `parsePayload` first and refuses a payload that doesn't parse.
2. The worker claims the next due row and gets a lease. A row whose kind this release doesn't know, or whose payload
   no longer parses, is dead-lettered with the code `invalid_payload`, and claim moves on to the next one.
3. `run-one-job.ts` renews the lease and calls the job's `run`. The job returns an outcome, or throws and
   `decideFailure` or the default rules choose between retry, defer and dead letter.
4. If a lease expires, the next claim asks the job's `effectState`. `acknowledged` finishes the job without running it.
   Anything else runs it again, so `run` has to cope with work that's already partly saved.

## Retention

A succeeded operation is kept for its job's `keepSucceededDays`. A job without it keeps them forever. The worker's
`operation-retention` planner deletes at most `OPERATION_RETENTION_ROWS_PER_MINUTE` a minute (2,000 by default), oldest
first, and counts them in `operations_pruned_total`. Attempts, schedule occurrences and leaderboard effects go with them.
Dead letters stay, and so does an operation that a replay or a dead letter action points at.

Before giving a job a window, check every key that points at `queue.operations` from its rows. Each needs
`ON DELETE CASCADE`, or the delete fails and the planner fails on every tick.

## How to add a job

A job needs no queue migration. The database doesn't check kinds or payloads, so `parsePayload` is the only validation.
If the job saves results of its own, those tables go in the owner's migrations.

1. Add the contract in `packages/modules/<owner>/jobs/<kind>-contract.ts`: the kind, its work classes and
   `parsePayload`. The payload type and its parse function belong to the owner too, never to the queue. If a request
   reserves the job with `reserveForAdmission` before it is admitted, also set `reservesAdmission: true`. The worker
   then activates a reservation whose request died after admission and rejects one whose request died before it, and the
   kind's admission dead-letter series are always reported. If the payload's `cohort` field names background groups that alerts must tell apart, list them in
   `cohorts` and in `operationCohort` in `packages/telemetry`.
2. Add the job in `jobs/<kind>-job.ts`, as `create<Name>Job(dependencies)` returning `defineJob({ ...contract,
failureCode, run })`. `clan/jobs/clan-refresh-job.ts` is a good one to copy. If the job can die after saving its
   result, give it `effectState` and return `acknowledged` once the result is final, so the next claim finishes the job
   instead of running it again.
3. Add the job to the owner's `create<Name>Jobs`, add its contract to the owner's `<name>JobContracts` next to it,
   and export the contract from its `index.ts`. An owner with its first job adds both, spreads the jobs into
   `createWorkerJobs` in `apps/api/src/worker/job-list.ts` and the contracts into `apps/api/src/job-contracts.ts`.
   The worker refuses to start when its jobs and the contracts differ. If the owner doesn't use the queue yet, add
   `queue` to its `dependsOn` and to `capabilityDependencies` in `tooling/architecture/src/current-policy.ts`.
4. Make sure the kind fits in the dead-letter metric. `operation_dead_letters` is at 130 of its 256 series (19 kinds
   across 6 work classes, 12 admission series, and 4 for the player refresh cohorts). A kind adds 6, plus one for each
   of its `cohorts` in each of its work classes. Dropped series break the dead-letter alert, so check the limit in
   `createTelemetry` first. A test in `apps/api/tests/refresh-operations.postgres.test.ts` fails when the API and
   worker telemetry drops a contract's series.
5. Test it with `runJobOnce` from `@brawltome/queue/testing`.
6. Ship that. A new kind's job has to ship one release before anything writes that kind. During a deploy the old worker
   is still claiming, and it dead-letters a kind it doesn't know.
7. In the next release, start writing it: a call to `acceptOperation`, or a planner in
   `packages/modules/<owner>/planners/` if the worker decides on each tick whether to write it. The planner's `tick()`
   returns how many operations it enqueued, and `apps/api/src/worker/planners.ts` lists it.
   For a job on a fixed schedule, the schedule's type is the owner's own, built on
   `FixedSchedule<Payload>`, and the owner reconciles it with `reconcileFixedSchedule` and the job's contract, which
   gives the schedule its kind. A scheduled job's contract also sets `scheduled: true`, or `schedule_lateness_ms`
   never reports it. If a window must not start a second run while one is still active, set `activeScheduleKey`:
   every window of a schedule then shares the dedupe key `schedule:<id>:<activeScheduleKey>`. Live rows hold that
   key, so never change it once shipped. If a run on the same resource can stand in for a due window, list the
   sections it must have committed in `satisfiedBySections`: when a run on the schedule's resource succeeded and
   committed all of them since the window came due, the window starts no run and its occurrence points at that run.
   If a new window should replace a run that is still queued or running, set `readAppliedEffects` to a function that
   returns which of the given effect operation ids have a saved result. When a window comes due, the schedule's
   queued and running runs without a saved result are dead-lettered with the code `superseded_scheduled_operation`.
   The function runs after those rows are locked, so the job has to lock its operation row before it saves the
   result, as `rankings.record_leaderboard_effect` does.
