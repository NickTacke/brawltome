import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const sourceRoot = join(import.meta.dir, '../src')

// small uppercase is only for labels that sit on numbers: column headers, stat labels, tags and hex values
// these files hold those label styles, and code that wants small caps imports smallCaps or statLabel from player-styles
const filesWithSmallCaps = new Set([
  'components/desktop-app/card-parts.tsx',
  'components/guild/MemberTable.tsx',
  'components/match/lead/LeadPanel.tsx',
  'components/MobileMenu.tsx',
  'components/player/player-styles.ts',
  'components/table-styles.ts',
  'components/theme/ThemeEditor.tsx',
])

const casePatterns = [
  // the class inside a string, so a comment that mentions the word is fine
  /['"`][^'"`]*\buppercase\b[^'"`]*['"`]/,
  /text-transform:\s*uppercase/,
  // capitals typed into jsx text, such as >WIN RATE:<, acronyms of three letters stay allowed
  />\s*[A-Z]{2,}(?: [A-Z]{2,})+:?\s*</,
  />\s*[A-Z]{4,}:?\s*</,
]

function sourceFiles(): string[] {
  const entries = readdirSync(sourceRoot, { recursive: true, encoding: 'utf8' })

  return entries.filter((entry) => /\.(tsx?|css)$/.test(entry))
}

function uppercaseOutsideLabels(path: string): string[] {
  if (filesWithSmallCaps.has(path)) {
    return []
  }

  const lines = readFileSync(join(sourceRoot, path), 'utf8').split('\n')

  return lines
    .map((line, index) => ({ line, lineNumber: index + 1 }))
    .filter(({ line }) => casePatterns.some((pattern) => pattern.test(line)))
    .map(({ line, lineNumber }) => `${path}:${lineNumber}: ${line.trim()}`)
}

describe('letter case', () => {
  test('keeps small uppercase to labels on numbers, everything else is sentence case', () => {
    expect(sourceFiles().flatMap(uppercaseOutsideLabels)).toEqual([])
  })
})
