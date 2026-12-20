import { mkdir, open, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { Sql } from '@brawltome/foundation'
import { createClient, listClients, revokeClient } from './clients'

// bun run replay-api-client create --name <site> --daily-limit <parses> [--folder <dir>]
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

  if (command === 'create') return create(args, deps)

  if (command === 'revoke') return revoke(args, deps)

  if (command === 'list') return list(deps)

  throw new ClientCommandError(`unknown command ${command ?? '(none)'}: use create, revoke or list`)
}

async function create(args: string[], deps: ClientCommandDeps): Promise<void> {
  const name = nameOf(args)
  const dailyParseLimit = Number(option(args, '--daily-limit'))

  if (!Number.isInteger(dailyParseLimit) || dailyParseLimit < 1) {
    throw new ClientCommandError('--daily-limit must be a whole number above 0')
  }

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
    const { client, key } = await createClient(deps.sql, { name, dailyParseLimit })

    await file.writeFile(key)
    deps.print(`created ${client.name} (${client.keyPrefix}), ${dailyParseLimit} parses a day`)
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

async function revoke(args: string[], deps: ClientCommandDeps): Promise<void> {
  const name = nameOf(args)

  if (!(await revokeClient(deps.sql, name))) throw new ClientCommandError(`${name} has no live key`)

  deps.print(`revoked the key of ${name}`)
}

async function list(deps: ClientCommandDeps): Promise<void> {
  for (const client of await listClients(deps.sql)) {
    const created = client.createdAt.toISOString().slice(0, 10)

    deps.print(`${client.name}  ${client.keyPrefix}  ${client.status}  ${client.dailyParseLimit}/day  since ${created}`)
  }
}

function nameOf(args: string[]): string {
  const name = option(args, '--name')

  if (!name || !namePattern.test(name)) {
    throw new ClientCommandError('--name must be 1 to 64 lowercase letters, digits, dots or dashes')
  }

  return name
}

function option(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag)

  if (index < 0) return undefined

  const value = args[index + 1]

  if (value === undefined || value.startsWith('--')) throw new ClientCommandError(`${flag} needs a value`)

  return value
}
