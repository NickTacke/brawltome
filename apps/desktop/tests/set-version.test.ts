import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setVersion } from '../scripts/set-version'

const DESKTOP_FOLDER = path.dirname(import.meta.dir)
const VERSION_FILES = ['app/tauri.conf.json', 'Cargo.toml', 'Cargo.lock']

let folder: string

function read(file: string): string {
  return readFileSync(path.join(folder, file), 'utf8')
}

// a checkout on Windows has its own line endings
function readFromRepository(file: string): string {
  return readFileSync(path.join(DESKTOP_FOLDER, file), 'utf8').replaceAll('\r\n', '\n')
}

function changedLines(file: string): string[] {
  const before = new Set(readFromRepository(file).split('\n'))

  return read(file)
    .split('\n')
    .filter((line) => !before.has(line))
}

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'set-version-'))
  mkdirSync(path.join(folder, 'app'))

  for (const file of VERSION_FILES) {
    writeFileSync(path.join(folder, file), readFromRepository(file))
  }
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

describe('setting the version', () => {
  test('changes only the version line of each file', () => {
    setVersion(folder, '9.8.7-beta.6')

    expect(changedLines('app/tauri.conf.json')).toEqual(['  "version": "9.8.7-beta.6",'])
    expect(changedLines('Cargo.toml')).toEqual(['version = "9.8.7-beta.6"'])
    expect(changedLines('Cargo.lock')).toEqual(['version = "9.8.7-beta.6"'])
    expect(read('Cargo.lock')).toContain('name = "brawltome-desktop"\nversion = "9.8.7-beta.6"')
  })

  test('finds the version in a checkout with Windows line endings', () => {
    for (const file of VERSION_FILES) {
      writeFileSync(path.join(folder, file), read(file).replaceAll('\n', '\r\n'))
    }

    setVersion(folder, '9.8.7')

    expect(read('Cargo.lock')).toContain('name = "brawltome-desktop"\r\nversion = "9.8.7"\r\n')
    expect(JSON.parse(read('app/tauri.conf.json')).version).toBe('9.8.7')
  })

  test.each(['', 'v0.2.0', '0.2', '0.2.0-', '0.2.0"'])('refuses %p', (version) => {
    expect(() => setVersion(folder, version)).toThrow('is not a version')
    expect(changedLines('app/tauri.conf.json')).toEqual([])
  })

  test('says which file has no version', () => {
    writeFileSync(path.join(folder, 'Cargo.toml'), '[workspace]\n')

    expect(() => setVersion(folder, '9.8.7')).toThrow('Cargo.toml')
  })
})
