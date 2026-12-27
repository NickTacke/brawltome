import type { Sql } from '@brawltome/foundation'
import type { RereadScope } from './build-rereads'
import { newestBuild, queueReparsesBehind, REREAD_SCOPES, registerBuildReread } from './build-rereads'

// bun run replay-build --build <build> --reread <all|incomplete|none>
// bun run replay-build --reread-behind [--dry-run]

export type BuildCommandDeps = { sql: Sql; print: (line: string) => void }

export class BuildCommandError extends Error {}

const usage = `use --build <build> --reread <${REREAD_SCOPES.join('|')}>, or --reread-behind [--dry-run]`

// the name of the build's folder on the replay vm, as the worker reports it
const buildPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export async function runBuildCommand(args: string[], deps: BuildCommandDeps): Promise<void> {
  if (args[0] === '--reread-behind') {
    await rereadBehind(isDryRunOf(args), deps)

    return
  }

  const { build, scope } = readArgs(args)

  await registerBuildReread(deps.sql, build, scope)
  deps.print(`${build} will read again: ${scope}`)

  // a name the worker never reports would leave its build to read every match, so the two are shown together
  deps.print(`the newest build the worker reported: ${(await newestBuild(deps.sql)) ?? '(none)'}`)
}

// queues every match the newest build didn't read, for a build registered for fewer that should read them after all
async function rereadBehind(isDryRun: boolean, deps: BuildCommandDeps): Promise<void> {
  const behind = await queueReparsesBehind(deps.sql, { isDryRun })

  if (!behind) {
    throw new BuildCommandError('the worker never reported a build, so no match is behind one')
  }

  deps.print(`the newest build the worker reported: ${behind.build}`)
  deps.print(isDryRun ? `matches it would queue: ${behind.count}` : `matches queued to read again: ${behind.count}`)
}

function isDryRunOf(args: string[]): boolean {
  const [, ...rest] = args

  if (rest.length === 0) {
    return false
  }

  if (rest.length === 1 && rest[0] === '--dry-run') {
    return true
  }

  throw new BuildCommandError(usage)
}

// every argument is accounted for: a mistyped flag that went unnoticed would read every match again
function readArgs(args: string[]): { build: string; scope: RereadScope } {
  const [buildFlag, build, rereadFlag, reread, ...rest] = args

  if (buildFlag !== '--build' || rereadFlag !== '--reread' || rest.length > 0) {
    throw new BuildCommandError(usage)
  }

  if (!build || !buildPattern.test(build)) {
    throw new BuildCommandError(`--build must be the name of a build's folder: ${usage}`)
  }

  const scope = REREAD_SCOPES.find((known) => known === reread)

  if (!scope) {
    throw new BuildCommandError(`--reread doesn't know ${reread ?? '(none)'}: ${usage}`)
  }

  return { build, scope }
}
