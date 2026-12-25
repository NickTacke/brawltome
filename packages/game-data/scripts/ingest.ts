#!/usr/bin/env bun
// regenerates src/generated from locally extracted SWZ dumps
// BRAWLTOME_SWZ_EXTRACT_ROOT must point at a complete extract

import { accessSync, constants, readFileSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { Legend } from '../src/types'

const OUT_DIR = join(import.meta.dir, '..', 'src', 'generated')

const EXTRACT_ERROR = 'BRAWLTOME_SWZ_EXTRACT_ROOT must be an absolute directory containing Game/_manifest.json'

export function resolveExtractRoot(input: string | undefined): string {
  if (!input || input.trim() === '' || !isAbsolute(input)) {
    throw new Error(EXTRACT_ERROR)
  }

  try {
    if (!statSync(input).isDirectory()) {
      throw new Error(EXTRACT_ERROR)
    }

    accessSync(join(input, 'Game', '_manifest.json'), constants.R_OK)
  } catch {
    throw new Error(EXTRACT_ERROR)
  }

  return input
}

type ManifestEntry = { i: number; sniff: string }

function readManifest(extractRoot: string, dir: string): ManifestEntry[] {
  let manifest: unknown

  try {
    manifest = JSON.parse(readFileSync(join(extractRoot, dir, '_manifest.json'), 'utf8'))
  } catch (error) {
    throw new Error(`failed to read ${dir}/_manifest.json`, { cause: error })
  }

  if (!Array.isArray(manifest) || !manifest.every(isManifestEntry)) {
    throw new Error(`${dir}/_manifest.json is not a list of { i, sniff } entries`)
  }

  return manifest
}

function isManifestEntry(value: unknown): value is ManifestEntry {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return 'i' in value && typeof value.i === 'number' && 'sniff' in value && typeof value.sniff === 'string'
}

function findXmlEntry(extractRoot: string, dir: string, sniff: string): string {
  const manifest = readManifest(extractRoot, dir)
  const row = manifest.find((m) => m.sniff === sniff)

  if (!row) {
    throw new Error(`no entry with sniff=${sniff} in ${dir}`)
  }

  const pad = String(row.i).padStart(3, '0')

  return join(extractRoot, dir, `entry-${pad}.xml`)
}

// Qinghua's display name ships `&amp;`, and `&amp;` decodes last so `&amp;lt;` becomes `&lt;`, not `<`
function decodeEntities(s: string): string {
  return s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

function extractRecords(xml: string, tag: string): Array<Map<string, string>> {
  const open = new RegExp(`<${tag}\\s+[^>]*>`, 'g')
  const records: Array<Map<string, string>> = []
  let match: RegExpExecArray | null = open.exec(xml)

  while (match) {
    const start = match.index + match[0].length
    const closeIdx = xml.indexOf(`</${tag}>`, start)

    if (closeIdx === -1) {
      break
    }

    const body = xml.slice(start, closeIdx)

    const attrsOpen = match[0].slice(tag.length + 1, -1)
    const record = new Map<string, string>()

    for (const a of attrsOpen.matchAll(/(\w+)="([^"]*)"/g)) {
      record.set(a[1], decodeEntities(a[2]))
    }

    let depth = 0
    let tagName = ''
    let tagStart = -1

    for (let i = 0; i < body.length; i++) {
      const ch = body[i]

      if (ch !== '<') {
        continue
      }

      if (body[i + 1] === '/') {
        if (depth === 1 && tagName) {
          const valEnd = body.indexOf('<', tagStart)
          const value = decodeEntities(body.slice(tagStart, valEnd).trim())

          if (!record.has(tagName)) {
            record.set(tagName, value)
          }
        }

        depth--
        tagName = ''
        i = body.indexOf('>', i)
      } else if (body[i + 1] === '!') {
        i = body.indexOf('-->', i) + 2
      } else {
        depth++
        if (depth === 1) {
          const gt = body.indexOf('>', i)
          const inner = body.slice(i + 1, gt)
          const nameEnd = inner.search(/[\s/>]/)

          tagName = inner.slice(0, nameEnd === -1 ? inner.length : nameEnd)
          const selfClose = body[gt - 1] === '/'

          tagStart = gt + 1
          if (selfClose) {
            depth--
            tagName = ''
          }

          i = gt
        }
      }
    }

    records.push(record)
    match = open.exec(xml)
  }

  return records
}

const str = (r: Map<string, string>, k: string): string | null => {
  const v = r.get(k)

  return v === undefined || v === '' || v === '--' || v === '---' ? null : v
}

const numv = (r: Map<string, string>, k: string, fallback = 0): number => {
  const v = str(r, k)

  if (v === null) {
    return fallback
  }

  const n = Number(v)

  return Number.isFinite(n) ? n : fallback
}

const boolv = (r: Map<string, string>, k: string): boolean => {
  const v = r.get(k)

  return v === 'TRUE' || v === 'True' || v === 'true' || v === '1'
}

function loadLegends(extractRoot: string): Legend[] {
  const xml = readFileSync(findXmlEntry(extractRoot, 'Game', 'HeroTypes'), 'utf8')

  // inactive and beta heroes (DEFAULT_CHARACTER, Random) stay in knownHeroIds
  // so historical replays that reference them pass validation
  return extractRecords(xml, 'HeroType')
    .filter((r) => r.get('HeroName') && r.get('HeroName') !== 'Template')
    .map((r) => ({
      heroId: numv(r, 'HeroID'),
      heroName: r.get('HeroName') ?? '',
      displayName: str(r, 'HeroDisplayName') ?? '',
      strength: numv(r, 'Strength'),
      dexterity: numv(r, 'Dexterity'),
      weight: numv(r, 'Weight'),
      speed: numv(r, 'Speed'),
      weaponOne: str(r, 'BaseWeapon1') ?? '',
      weaponTwo: str(r, 'BaseWeapon2') ?? '',
      isActive: boolv(r, 'IsActive'),
      isBeta: boolv(r, 'IsBeta'),
    }))
}

const assertUnique = (name: string, values: ReadonlyArray<string | number>): void => {
  const seen = new Set<string | number>()

  for (const value of values) {
    if (seen.has(value)) {
      throw new Error(`${name} contains duplicate ${value}`)
    }

    seen.add(value)
  }
}

function validateLegends(legends: readonly Legend[]): void {
  if (legends.length === 0) {
    throw new Error('legends generated no rows')
  }

  assertUnique(
    'legend heroId',
    legends.map(({ heroId }) => heroId),
  )

  assertUnique(
    'legend heroName',
    legends.map(({ heroName }) => heroName),
  )

  for (const { heroId, heroName } of legends) {
    if (!Number.isSafeInteger(heroId) || heroId < 0 || heroName.trim() === '') {
      throw new Error(`legends contains invalid id/name ${heroId}/${JSON.stringify(heroName)}`)
    }
  }
}

function emitLegends(outputDir: string, legends: readonly Legend[]): void {
  // cast through a second constant so TS doesn't infer a huge tuple type
  // and fail with "union too complex" on large tables
  const body = `// @generated by packages/game-data/scripts/ingest.ts - do not edit.\nimport type { Legend } from '../types'\n\nconst data = ${JSON.stringify(legends, null, 2)} as const\n\nexport const legends: readonly Legend[] = data as unknown as readonly Legend[]\n`

  writeFileSync(join(outputDir, 'legends.ts'), body)
  console.log(`wrote legends.ts  (${legends.length} rows)`)
}

export function refreshGeneratedData(extractRoot: string, outputDir: string = OUT_DIR): void {
  const legends = loadLegends(extractRoot)

  validateLegends(legends)
  emitLegends(outputDir, legends)
}

if (import.meta.main) {
  refreshGeneratedData(resolveExtractRoot(process.env.BRAWLTOME_SWZ_EXTRACT_ROOT))
}
