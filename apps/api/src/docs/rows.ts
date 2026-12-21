import type { Chunk } from './chunks'
import { listChunks } from './chunks'
import type { Heading, MarkdownRenderer, RenderedMarkdown } from './markdown'

// a part made in code, with the headings it brings to the page
export type Embeds = Record<string, RenderedMarkdown>

// pairs: each text with the picture or code right after it, the code in tabs when there are several forms of one call.
// sections: a package readme is mostly text and tables, so each heading's text sits in a narrow column and its
// tables, pictures and code in a wide one; text after one of those starts the next row
export type RowLayout = 'pairs' | 'sections'

type Row = { leads: Chunk[]; asides: Chunk[] }

const standsAlone = (chunk: Chunk) => chunk.kind === 'embed' || chunk.kind === 'table'

const startsSection = (chunk: Chunk | undefined) => chunk?.kind === 'prose' && chunk.text.startsWith('## ')

const startsSubsection = (chunk: Chunk | undefined) => chunk?.kind === 'prose' && chunk.text.startsWith('### ')

// what goes beside a text when rows are pairs; in sections a table does too
const isExample = (chunk: Chunk) => chunk.kind === 'code' || chunk.kind === 'image'

const isAnswer = (chunk: Chunk) => chunk.kind === 'code' && chunk.language === 'json'

const isBareHeading = (chunk: Chunk) => chunk.kind === 'prose' && /^#+ [^\n]*$/.test(chunk.text.trim())

// three or more pictures side by side
const isPictureRow = (chunk: Chunk) => chunk.kind === 'table' && /^\|( !\[[^|]*\|){3,}/m.test(chunk.text)

// "Their parts have names too:" belongs with what comes after it
const introducesNext = (chunk: Chunk) => chunk.kind === 'prose' && chunk.text.trimEnd().endsWith(':')

// text after a table, picture or code begins a new row, unless the row so far holds only its heading, which takes
// the text beside it
const startsSubRow = (row: Row, chunk: Chunk) =>
  chunk.kind === 'prose' && row.asides.length > 0 && (introducesNext(chunk) || !row.leads.every(isBareHeading))

// text starts a row and the pictures and code after it join that row; an embed or a table is a row of its own
function listPairRows(chunks: Chunk[]): Row[] {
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

// a heading starts a row; its tables, pictures and code go to the wide column
function listSectionRows(chunks: Chunk[]): Row[] {
  const rows: Row[] = []
  let row: Row | undefined

  for (const chunk of chunks) {
    const isHeading = startsSection(chunk) || startsSubsection(chunk)

    if (!row || isHeading || startsSubRow(row, chunk)) {
      row = { leads: [], asides: [] }
      rows.push(row)
    }

    if (isExample(chunk) || chunk.kind === 'table') {
      row.asides.push(chunk)
    } else {
      row.leads.push(chunk)
    }
  }

  return rows.map(spanWideRow).map(moveTextAside)
}

// a heading with nothing to say beside its table, picture or code puts them under it, across the page. pictures in
// a row need that width too
function spanWideRow(row: Row): Row {
  const needsPage = row.leads.every(isBareHeading) || row.asides.some(isPictureRow)

  if (row.asides.length === 0 || !needsPage) {
    return row
  }

  return { leads: [...row.leads, ...row.asides], asides: [] }
}

// a section with text only keeps its heading in the narrow column and moves the text to the wide one
function moveTextAside(row: Row): Row {
  const [first, ...rest] = row.leads
  const isHeadingRow = startsSection(first) || startsSubsection(first)
  const isSpread = row.asides.length > 0 || rest.some(standsAlone)

  if (isSpread || first?.kind !== 'prose' || !isHeadingRow || isBareHeading(first)) {
    return row
  }

  const [heading, ...text] = first.text.split('\n')
  const asides: Chunk[] = [{ kind: 'prose', text: text.join('\n') }, ...rest]

  return { leads: [{ kind: 'prose', text: heading }], asides }
}

type RenderContext = { markdown: MarkdownRenderer; embeds: Embeds; layout: RowLayout; headings: Heading[] }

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

  if (context.layout === 'sections') {
    return asides.map(render).join('')
  }

  const pictures = asides.filter((chunk) => chunk.kind === 'image').map(render)
  const forms = asides.filter((chunk) => chunk.kind === 'code' && !isAnswer(chunk)).map(render)
  const answers = asides.filter(isAnswer).map(render)
  const tabs = forms.length > 1 ? `<div class="code-tabs">${forms.join('')}</div>` : forms.join('')

  return `${pictures.join('')}${tabs}${answers.join('')}`
}

function rowClass(row: Row): string {
  if (startsSection(row.leads[0])) {
    return ' row-section'
  }

  return startsSubsection(row.leads[0]) ? ' row-subsection' : ''
}

function renderRow(row: Row, context: RenderContext): string {
  const lead = row.leads.map((chunk) => renderChunk(chunk, context)).join('\n')
  const asides = renderAsides(row.asides, context)
  const sectionClass = rowClass(row)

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

  if (layout === 'sections') {
    return { html: `<div class="readme">${html}</div>`, headings: context.headings }
  }

  return { html, headings: context.headings }
}
