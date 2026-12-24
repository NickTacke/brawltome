import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Sql } from '@brawltome/foundation'
import { ClientCommandError, runClientCommand } from '../../client-keys-cli'

// the command must not reach the database before it knows it can write the key down
const refusingSql = (() => {
  throw new Error('the command read the database')
}) as unknown as Sql

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

async function keyFolder(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'replay-api-keys-'))

  folders.push(folder)

  return folder
}

describe('the replay-api client command', () => {
  test('refuses to create a key over a file left from an earlier one', async () => {
    const folder = await keyFolder()
    const path = join(folder, 'site.key')

    await writeFile(path, 'bt_anoldkey', { mode: 0o600 })

    const create = runClientCommand(['create', '--name', 'site', '--daily-limit', '10'], {
      sql: refusingSql,
      keyFolder: folder,
      print: () => {},
    })

    await expect(create).rejects.toThrow(ClientCommandError)
    await expect(create).rejects.toThrow(`${path} holds the key of an earlier site; delete it and run this again`)
    expect(await readFile(path, 'utf8')).toBe('bt_anoldkey')
  })
})
