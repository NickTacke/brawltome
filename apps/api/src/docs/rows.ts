import type { Chunk } from './chunks'
import { listChunks } from './chunks'
import type { Heading, MarkdownRenderer, RenderedMarkdown } from './markdown'

// a part made in code, with the headings it brings to the page
export type Embeds = Record<string, RenderedMarkdown>

// pairs: each text with the code right after it, the code in tabs when there are several forms of one call.
// sections: a package readme puts a heading's code before or after its text, so a heading never stands alone and
// text after code starts the next row
export type RowLayout = 'pairs' | 'sections'

type CodeChunk = Extract<Chunk, { kind: 'code' }>

type Row = { leads: Chunk[]; asides: CodeChunk[] }

const standsAlone = (chunk: Chunk) => chunk.kind === 'embed' || chunk.kind === 'table'

const startsSection = (chunk: Chunk | undefined) => chunk?.kind === 'prose' && chunk.text.startsWith('## ')

const isBareHeading = (chunk: Chunk) => chunk.kind === 'prose' && /^#+ [^\n]*$/.test(chunk.text.trim())

// text after code begins a new row, unless the row so far holds only its heading
const startsSubRow = (row: Row, chunk: Chunk) =>
  chunk.kind === 'prose' && row.asides.length > 0 && !row.leads.every(isBareHeading)

// text starts a row and the code after it joins that row; an embed or a table is a row of its own
function listPairRows(chunks: Chunk[]): Row[] {
  const rows: Row[] = []

  for (const chunk of chunks) {
    const last = rows.at(-1)

    if (chunk.kind !== 'code') {
      rows.push({ leads: [chunk], asides: [] })
      continue
    }

    if (!last || last.leads.some(standsAlone)) {
      rows.push({ leads: [], asides: [chunk] })
      continue
    }

    last.asides.push(chunk)
  }

  return rows
}

// a heading starts a row and its code joins it; a table is a row of its own
function listSectionRows(chunks: Chunk[]): Row[] {
  const rows: Row[] = []
  let row: Row | undefined

  for (const chunk of chunks) {
    if (standsAlone(chunk)) {
      rows.push({ leads: [chunk], asides: [] })
      row = undefined
      continue
    }

    if (!row || startsSection(chunk) || startsSubRow(row, chunk)) {
      row = { leads: [], asides: [] }
      rows.push(row)
    }

    if (chunk.kind === 'code') {
      row.asides.push(chunk)
    } else {
      row.leads.push(chunk)
    }
  }

  return rows
}

function renderChunk(chunk: Chunk, markdown: MarkdownRenderer, embeds: Embeds, headings: Heading[]): string {
  const rendered = chunk.kind === 'embed' ? embeds[chunk.name] : markdown(chunk.text)

  if (rendered === undefined) {
    throw new Error(`render the docs: a page embeds a part that doesn't exist: ${JSON.stringify(chunk)}`)
  }

  headings.push(...rendered.headings)

  return rendered.html
}

// several code blocks next to one text say the same in different forms, so the page script makes them tabs.
// JSON is what comes back, and stays a block of its own under them
function renderAsides(asides: CodeChunk[], markdown: MarkdownRenderer, layout: RowLayout): string {
  const render = (chunk: CodeChunk) => markdown(chunk.text).html

  if (layout === 'sections') {
    return asides.map(render).join('')
  }

  const forms = asides.filter((chunk) => chunk.language !== 'json').map(render)
  const answers = asides.filter((chunk) => chunk.language === 'json').map(render)
  const tabs = forms.length > 1 ? `<div class="code-tabs">${forms.join('')}</div>` : forms.join('')

  return `${tabs}${answers.join('')}`
}

type RenderContext = { markdown: MarkdownRenderer; embeds: Embeds; layout: RowLayout; headings: Heading[] }

function renderRow(row: Row, context: RenderContext): string {
  const { markdown, embeds, layout, headings } = context
  const lead = row.leads.map((chunk) => renderChunk(chunk, markdown, embeds, headings)).join('\n')
  const asides = renderAsides(row.asides, markdown, layout)
  const sectionClass = startsSection(row.leads[0]) ? ' row-section' : ''

  if (lead === '' || asides === '') {
    return `<div class="row${sectionClass}">${lead}${asides}</div>`
  }

  return `<div class="row row-split${sectionClass}"><div class="row-text">${lead}</div><div class="row-aside">${asides}</div></div>`
}

export function renderRows(
  text: string,
  markdown: MarkdownRenderer,
  embeds: Embeds = {},
  layout: RowLayout = 'pairs',
): RenderedMarkdown {
  const context: RenderContext = { markdown, embeds, layout, headings: [] }
  const chunks = listChunks(text)
  const rows = layout === 'sections' ? listSectionRows(chunks) : listPairRows(chunks)
  const html = rows.map((row) => renderRow(row, context)).join('\n')

  return { html, headings: context.headings }
}
