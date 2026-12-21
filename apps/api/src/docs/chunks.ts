export type Chunk =
  | { kind: 'prose'; text: string }
  | { kind: 'code'; text: string; language: string }
  | { kind: 'embed'; name: string }
  | { kind: 'table'; text: string }
  | { kind: 'image'; text: string }

const fence = '```'

function fenceChunk(lines: string[]): Chunk {
  const [language = '', name = ''] = lines[0].slice(fence.length).split(' ')

  if (language === 'embed') {
    return { kind: 'embed', name }
  }

  return { kind: 'code', text: lines.join('\n'), language }
}

function findFenceEnd(lines: string[], start: number): number {
  const end = lines.findIndex((line, index) => index > start && line.trimEnd() === fence)

  if (end === -1) {
    throw new Error(`split a docs page: the code fence on line ${start + 1} never closes`)
  }

  return end
}

// a table is a "|" line with a "| --- |" line under it; a lone "|" line is text
const startsTable = (lines: string[], index: number) =>
  lines[index].startsWith('|') && /^\|[\s:|-]+\|?\s*$/.test(lines[index + 1] ?? '')

function findTableEnd(lines: string[], start: number): number {
  const end = lines.findIndex((line, index) => index > start && !line.startsWith('|'))

  return end === -1 ? lines.length : end
}

const isPicture = (line: string) => /^!\[[^\]]*\]\([^)]+\)$/.test(line.trimEnd())

// a page is cut at its code fences, its tables, pictures on a line of their own and each "## " and "### " heading, so
// a section's text can sit next to its code, tables and pictures. a fence named embed stands for a part made in code,
// such as the list of areas
export function listChunks(markdown: string): Chunk[] {
  const lines = markdown.split('\n')
  const chunks: Chunk[] = []
  let prose: string[] = []
  let index = 0

  function closeProse(): void {
    const text = prose.join('\n')

    if (text.trim() !== '') {
      chunks.push({ kind: 'prose', text })
    }

    prose = []
  }

  while (index < lines.length) {
    const line = lines[index]

    if (line.startsWith(fence)) {
      const end = findFenceEnd(lines, index)

      closeProse()
      chunks.push(fenceChunk(lines.slice(index, end + 1)))
      index = end + 1
      continue
    }

    if (startsTable(lines, index)) {
      const end = findTableEnd(lines, index)

      closeProse()
      chunks.push({ kind: 'table', text: lines.slice(index, end).join('\n') })
      index = end
      continue
    }

    if (isPicture(line)) {
      closeProse()
      chunks.push({ kind: 'image', text: line })
      index += 1
      continue
    }

    if (line.startsWith('## ') || line.startsWith('### ')) {
      closeProse()
    }

    prose.push(line)
    index += 1
  }

  closeProse()

  return chunks
}
