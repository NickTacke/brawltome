import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dir, '../../..')
const configuration = readFileSync(resolve(root, 'infra/app/postgres/pgbackrest.conf'), 'utf8')

const settings = new Map(
  configuration
    .split('\n')
    .filter((line) => /^[a-z0-9-]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)] as const),
)

describe('pgBackRest image configuration', () => {
  test('uses the R2 account the api uses', () => {
    const compose = readFileSync(resolve(root, 'infra/app/compose.yml'), 'utf8')
    const apiEndpoint = compose.match(/^\s+R2_ENDPOINT: https:\/\/(\S+)$/m)?.[1]

    expect(apiEndpoint).toMatch(/^[0-9a-f]{32}\.r2\.cloudflarestorage\.com$/)
    expect(settings.get('repo1-s3-endpoint')).toBe(apiEndpoint)
  })

  test('keeps the keys and the passphrase out of the image', () => {
    for (const secret of ['repo1-s3-key', 'repo1-s3-key-secret', 'repo1-cipher-pass']) {
      expect(settings.has(secret), secret).toBe(false)
    }

    expect(settings.get('repo1-cipher-type')).toBe('aes-256-cbc')
  })

  test('archives WAL to the stanza the configuration defines', () => {
    const dockerfile = readFileSync(resolve(root, 'Dockerfile'), 'utf8')

    expect(configuration).toContain('[brawltome]\n')
    expect(dockerfile).toContain('"archive_command=pgbackrest --stanza=brawltome archive-push %p"')
    expect(dockerfile).toContain('"archive_mode=on"')
  })
})
