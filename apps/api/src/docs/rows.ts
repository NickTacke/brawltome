import type { Chunk } from './chunks'
import { listChunks } from './chunks'
import type { Heading, MarkdownRenderer, RenderedMarkdown } from './markdown'

// a part made in code, with the headings it brings to the page
export type Embeds = Record<string, RenderedMarkdown>

type Row = { leads: Chunk[]; asides: Chunk[] }

const standsAlone = (chunk: Chunk) => chunk.kind === 'embed' || chunk.kind === 'table'

const startsSection = (chunk: Chunk | undefined) => chunk?.kind === 'prose' && chunk.text.startsWith('## ')

const isExample = (chunk: Chunk) => chunk.kind === 'code' || chunk.kind === 'image'

const isAnswer = (chunk: Chunk) => chunk.kind === 'code' && chunk.language === 'json'

// text starts a row and the pictures and code after it join that row; an embed or a table is a row of its own
function listRows(chunks: Chunk[]): Row[] {
  const rows: Row[] = []

  for (const chunk of chunks) {
    const last = rows.at(-1)

    if (!isExample(chunk)) {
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

type RenderContext = { markdown: MarkdownRenderer; embeds: Embeds; headings: Heading[] }

function renderChunk(chunk: Chunk, context: RenderContext): string {
  const { markdown, embeds, headings } = context
  const rendered = chunk.kind === 'embed' ? embeds[chunk.name] : markdown(chunk.text)

  if (rendered === undefined) {
    throw new Error(`render the docs: a page embeds a part that doesn't exist: ${JSON.stringify(chunk)}`)
  }

  headings.push(...rendered.headings)

  return rendered.html
}

// several code blocks next to one text say the same in different forms, so the page script makes them tabs.
// JSON is what comes back, and stays a block of its own under them
function renderAsides(asides: Chunk[], context: RenderContext): string {
  const render = (chunk: Chunk) => renderChunk(chunk, context)

  const pictures = asides.filter((chunk) => chunk.kind === 'image').map(render)
  const forms = asides.filter((chunk) => chunk.kind === 'code' && !isAnswer(chunk)).map(render)
  const answers = asides.filter(isAnswer).map(render)
  const tabs = forms.length > 1 ? `<div class="code-tabs">${forms.join('')}</div>` : forms.join('')

  return `${pictures.join('')}${tabs}${answers.join('')}`
}

function renderRow(row: Row, context: RenderContext): string {
  const lead = row.leads.map((chunk) => renderChunk(chunk, context)).join('\n')
  const asides = renderAsides(row.asides, context)
  const sectionClass = startsSection(row.leads[0]) ? ' row-section' : ''

  if (lead === '' || asides === '') {
    return `<div class="row${sectionClass}">${lead}${asides}</div>`
  }

  return `<div class="row row-split${sectionClass}"><div class="row-text">${lead}</div><div class="row-aside">${asides}</div></div>`
}

// each text with the picture or code right after it, the code in tabs when there are several forms of one call
export function renderRows(text: string, markdown: MarkdownRenderer, embeds: Embeds = {}): RenderedMarkdown {
  const context: RenderContext = { markdown, embeds, headings: [] }
  const rows = listRows(listChunks(text))
  const html = rows.map((row) => renderRow(row, context)).join('\n')

  return { html, headings: context.headings }
}
