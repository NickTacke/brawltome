// writes the app's version into the three files that carry it: bun apps/desktop/scripts/set-version.ts 0.2.0

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z]+([.-][0-9A-Za-z]+)*)?$/

// each pattern keeps the text around the version, so nothing else in the file moves
const VERSION_PLACES = [
  { file: 'app/tauri.conf.json', pattern: /^( {2}"version": ")[^"]+(")/m },
  { file: 'Cargo.toml', pattern: /^(version = ")[^"]+(")/m },
  { file: 'Cargo.lock', pattern: /^(name = "brawltome-desktop"\r?\nversion = ")[^"]+(")/m },
]

export function setVersion(desktopFolder: string, version: string): void {
  if (!SEMVER.test(version)) {
    throw new Error(`"${version}" is not a version like 0.2.0 or 0.2.0-beta.3`)
  }

  for (const { file, pattern } of VERSION_PLACES) {
    const filePath = path.join(desktopFolder, file)
    const text = readFileSync(filePath, 'utf8')

    if (!pattern.test(text)) {
      throw new Error(`no version found in ${filePath}`)
    }

    writeFileSync(filePath, text.replace(pattern, `$1${version}$2`))
  }
}

if (import.meta.main) {
  setVersion(path.dirname(import.meta.dir), Bun.argv[2] ?? '')
}
