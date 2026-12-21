type Part = { heading: string; text: string }

export type ReadmeSection = { heading: string; text: string; subsections: ReadmeSection[] }

const fence = '```'

// cuts markdown at its headings of one depth; what comes before the first one is the opening
function splitAt(markdown: string, prefix: string): { opening: string; parts: Part[] } {
  const parts: Array<{ heading: string; lines: string[] }> = []
  const opening: string[] = []
  let isInFence = false

  for (const line of markdown.split('\n')) {
    if (line.startsWith(fence)) {
      isInFence = !isInFence
    }

    if (!isInFence && line.startsWith(prefix)) {
      parts.push({ heading: line.slice(prefix.length), lines: [] })
      continue
    }

    const lines = parts.at(-1)?.lines ?? opening

    lines.push(line)
  }

  return {
    opening: opening.join('\n').trim(),
    parts: parts.map(({ heading, lines }) => ({ heading, text: lines.join('\n').trim() })),
  }
}

function sectionOf({ heading, text }: Part): ReadmeSection {
  const { opening, parts } = splitAt(text, '### ')
  const subsections = parts.map((part) => ({ ...part, subsections: [] }))

  return { heading, text: opening, subsections }
}

// a README as its opening and its "## " sections, each with the "### " ones in it
export function readReadme(readme: string): { opening: string; sections: ReadmeSection[] } {
  const { opening, parts } = splitAt(readme, '## ')

  return { opening, sections: parts.map(sectionOf) }
}

export function sectionNamed(sections: ReadmeSection[], heading: string): ReadmeSection {
  const section = sections.find((candidate) => candidate.heading === heading)

  if (!section) {
    throw new Error(`render the docs: the README has no section "${heading}"`)
  }

  return section
}

// the code in a section, each block under the label it gets on the page
export function labelledCode(section: ReadmeSection, labels: string[]): string[] {
  const blocks = [...section.text.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)]

  if (blocks.length !== labels.length) {
    throw new Error(`render the docs: "${section.heading}" has ${blocks.length} code blocks, not ${labels.length}`)
  }

  return labels.map((label, index) => `${fence}${blocks[index][1]} ${label}\n${blocks[index][2]}${fence}`)
}
