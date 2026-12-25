import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { refreshGeneratedData, resolveExtractRoot } from '../scripts/ingest'

const preflightMessage = 'BRAWLTOME_SWZ_EXTRACT_ROOT must be an absolute directory containing Game/_manifest.json'

test('requires an explicit complete extract root before refresh', () => {
  expect(() => resolveExtractRoot(undefined)).toThrow(preflightMessage)
  expect(() => resolveExtractRoot('research/swz-extract/out')).toThrow(preflightMessage)

  const root = mkdtempSync(join(tmpdir(), 'brawltome-extract-'))

  try {
    mkdirSync(join(root, 'Game'))
    expect(() => resolveExtractRoot(root)).toThrow(preflightMessage)
    writeFileSync(join(root, 'Game', '_manifest.json'), '[]')
    expect(resolveExtractRoot(root)).toBe(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('leaves the generated legends untouched when validation fails', () => {
  const root = mkdtempSync(join(tmpdir(), 'brawltome-refresh-'))
  const outputDir = join(root, 'generated')
  const legendsPath = join(outputDir, 'legends.ts')

  try {
    mkdirSync(join(root, 'Game'))
    mkdirSync(outputDir)
    writeFileSync(legendsPath, 'sentinel')
    writeFileSync(join(root, 'Game', '_manifest.json'), JSON.stringify([{ i: 0, sniff: 'HeroTypes' }]))

    writeFileSync(
      join(root, 'Game', 'entry-000.xml'),
      '<Root><HeroType id="1"><HeroID>3</HeroID><HeroName>Viking</HeroName><HeroDisplayName>Bodvar</HeroDisplayName></HeroType><HeroType id="2"><HeroID>3</HeroID><HeroName>Ninja</HeroName><HeroDisplayName>Hattori</HeroDisplayName></HeroType></Root>',
    )

    expect(() => refreshGeneratedData(root, outputDir)).toThrow('legend heroId contains duplicate 3')
    expect(readFileSync(legendsPath, 'utf8')).toBe('sentinel')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
