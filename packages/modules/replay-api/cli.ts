import { mkdir, open, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { Sql } from '@brawltome/foundation'
import type { ApiClient } from './clients'
import { createClient, listClients, revokeClient, setClientLimits } from './clients'
import { DEFAULT_DAILY_PARSE_LIMIT, DEFAULT_PUBLIC_DAILY_PARSE_LIMIT, DEFAULT_REQUEST_LIMIT_PER_WINDOW } from './limits'

// bun run replay-api-client create --name <site> [--daily-limit <parses>] [--request-limit <requests>]
//   [--public] [--folder <dir>]
// bun run replay-api-client set-limits --name <site> [--daily-limit <parses>] [--request-limit <requests>]
// bun run replay-api-client revoke --name <site>
// bun run replay-api-client list
//
// create writes the new key to <folder>/<site>.key, readable by its owner only, and prints the file's path, never
// the key: `pbcopy < <file>` hands it over without it reaching a terminal or a log

export type ClientCommandDeps = { sql: Sql; keyFolder: string; print: (line: string) => void }

export class ClientCommandError extends Error {}

const namePattern = /^[a-z0-9][a-z0-9.-]{0,63}$/

export async function runClientCommand(args: string[], deps: ClientCommandDeps): Promise<void> {
  const [command] = args

  if (command === 'create') {
    return create(args, deps)
  }

  if (command === 'set-limits') {
    return changeLimits(args, deps)
  }

  if (command === 'revoke') {
    return revoke(args, deps)
  }

  if (command === 'list') {
    return list(deps)
  }

  throw new ClientCommandError(`unknown command ${command ?? '(none)'}: use create, set-limits, revoke or list`)
}

async function create(args: string[], deps: ClientCommandDeps): Promise<void> {
  const name = nameOf(args)
  const isPublic = args.includes('--public')
  const defaultDailyLimit = isPublic ? DEFAULT_PUBLIC_DAILY_PARSE_LIMIT : DEFAULT_DAILY_PARSE_LIMIT
  const dailyParseLimit = limitOf(args, '--daily-limit') ?? defaultDailyLimit
  const requestLimitPerWindow = limitOf(args, '--request-limit') ?? DEFAULT_REQUEST_LIMIT_PER_WINDOW

  const folder = option(args, '--folder') ?? deps.keyFolder
  const path = join(folder, `${name}.key`)

  await mkdir(folder, { recursive: true, mode: 0o700 })

  // the file is made before the client, so no key is ever made that can't be written down
  const file = await open(path, 'wx', 0o600).catch((error: unknown) => {
    if (isAlreadyThere(error)) {
      throw new ClientCommandError(`${path} holds the key of an earlier ${name}; delete it and run this again`)
    }

    throw new ClientCommandError(`write the key to ${path}: ${String(error)}`)
  })

  try {
    const { client, key } = await createClient(deps.sql, { name, dailyParseLimit, requestLimitPerWindow, isPublic })

    await file.writeFile(key)
    deps.print(`created ${client.name} (${client.keyPrefix}), ${describeLimits(client)}`)
    deps.print(`its key is in ${path}`)
  } catch (error) {
    await unlink(path)
    throw error
  } finally {
    await file.close()
  }
}

function isAlreadyThere(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === 'EEXIST'
}

async function changeLimits(args: string[], deps: ClientCommandDeps): Promise<void> {
  const name = nameOf(args)

  const limits = {
    dailyParseLimit: limitOf(args, '--daily-limit'),
    requestLimitPerWindow: limitOf(args, '--request-limit'),
  }

  if (limits.dailyParseLimit === undefined && limits.requestLimitPerWindow === undefined) {
    throw new ClientCommandError('set-limits needs --daily-limit, --request-limit or both')
  }

  const client = await setClientLimits(deps.sql, name, limits)

  if (!client) {
    throw new ClientCommandError(`${name} has no live key`)
  }

  deps.print(`${client.name} now has ${describeLimits(client)}`)
}

async function revoke(args: string[], deps: ClientCommandDeps): Promise<void> {
  const name = nameOf(args)

  if (!(await revokeClient(deps.sql, name))) {
    throw new ClientCommandError(`${name} has no live key`)
  }

  deps.print(`revoked the key of ${name}`)
}

async function list(deps: ClientCommandDeps): Promise<void> {
  for (const client of await listClients(deps.sql)) {
    const created = client.createdAt.toISOString().slice(0, 10)
    const limits = `${client.dailyParseLimit} parses/day  ${client.requestLimitPerWindow} requests/window`

    deps.print(
      `${client.name}  ${client.keyPrefix}  ${client.status}  ${client.isPublic ? 'public' : 'invited'}  ${limits}  since ${created}`,
    )
  }
}

function describeLimits(client: ApiClient): string {
  return `${client.dailyParseLimit} parses a day and ${client.requestLimitPerWindow} requests a window`
}

function nameOf(args: string[]): string {
  const name = option(args, '--name')

  if (!name || !namePattern.test(name)) {
    throw new ClientCommandError('--name must be 1 to 64 lowercase letters, digits, dots or dashes')
  }

  return name
}

function limitOf(args: string[], flag: string): number | undefined {
  const raw = option(args, flag)

  if (raw === undefined) {
    return undefined
  }

  const limit = Number(raw)

  if (!Number.isInteger(limit) || limit < 1) {
    throw new ClientCommandError(`${flag} must be a whole number above 0`)
  }

  return limit
}

function option(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag)

  if (index < 0) {
    return undefined
  }

  const value = args[index + 1]

  if (value === undefined || value.startsWith('--')) {
    throw new ClientCommandError(`${flag} needs a value`)
  }

  return value
}
