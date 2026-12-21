import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const sourceRoot = join(import.meta.dir, '../src')

// small uppercase is only for labels that sit on numbers: column headers, stat labels, tags and hex values
const filesWithSmallCaps = [
  'components/guild/MemberTable.tsx',
  'components/home/RankedTable.tsx',
  'components/match/lead/LeadPanel.tsx',
  'components/MobileMenu.tsx',
  'components/player/player-styles.ts',
  'components/theme/ThemeEditor.tsx',
]

function filesUsingUppercase(): string[] {
  const entries = readdirSync(sourceRoot, { recursive: true, encoding: 'utf8' })
  const sourceFiles = entries.filter((entry) => /\.tsx?$/.test(entry))

  return sourceFiles.filter((entry) => /\buppercase\b/.test(readFileSync(join(sourceRoot, entry), 'utf8'))).sort()
}

describe('letter case', () => {
  test('keeps small uppercase to labels on numbers, everything else is sentence case', () => {
    expect(filesUsingUppercase()).toEqual([...filesWithSmallCaps].sort())
  })
})
