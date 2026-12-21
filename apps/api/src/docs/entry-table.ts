import type { Token, Tokens } from 'marked'
import { escapeHtml } from './markdown'

type ParseInline = (tokens: Token[]) => string

// a table with one of these over its first column names things to look up, so it reads as a list of entries
const entryHeads = new Set(['Prop', 'Call', 'Property'])

const colorValue = /^(#[0-9a-f]{6}|rgba?\([\d., ]+\))$/i

export function isEntryTable(table: Tokens.Table): boolean {
  return entryHeads.has(table.header[0].text)
}

function codesIn(tokens: Token[]): string[] {
  return tokens.filter((token) => token.type === 'codespan').map((token) => ('text' in token ? String(token.text) : ''))
}

function renderSwatch(value: string): string {
  return colorValue.test(value) ? `<i class="swatch" style="background: ${escapeHtml(value)}"></i>` : ''
}

function renderDefault(cell: Tokens.TableCell | undefined, parseInline: ParseInline): string {
  if (!cell || cell.text === '') {
    return ''
  }

  const swatches = codesIn(cell.tokens).map(renderSwatch).join('')

  return `Default: ${swatches}${parseInline(cell.tokens)}`
}

const inCode = (name: string) => `<code>${escapeHtml(name)}</code>`

// what a prop starts at, and the props that go with it, such as defaultStep and onStepChange
function renderNotes(defaultValue: string, companions: string[]): string {
  const goesWith = companions.length > 0 ? `Goes with ${companions.map(inCode).join(' and ')}` : ''
  const notes = [defaultValue, goesWith].filter((note) => note !== '')

  return notes.length > 0 ? `<p class="entry-notes">${notes.join('. ')}</p>` : ''
}

function sentence(html: string): string {
  return html === '' ? '' : `<p>${html[0].toUpperCase()}${html.slice(1)}</p>`
}

// one entry per row: its name and type on the left, what it does and its default on the right. a prop's row leads with
// one name and the others go with it; calls and properties that share a row are equals
export function renderEntryTable(table: Tokens.Table, parseInline: ParseInline): string {
  const columnOf = (name: string) => table.header.findIndex((head) => head.text === name)
  const typeColumn = columnOf('Type')
  const defaultColumn = columnOf('Default')
  const textColumn = table.header.length - 1
  const isPropTable = table.header[0].text === 'Prop'

  const entries = table.rows.map((row) => {
    const names = codesIn(row[0].tokens)
    const leading = isPropTable ? names.slice(0, 1) : names
    const companions = isPropTable ? names.slice(1) : []
    const type = codesIn(row[typeColumn]?.tokens ?? []).join(' ')
    const typeLine = type === '' ? '' : `<div class="entry-type">${escapeHtml(type)}</div>`
    const text = sentence(parseInline(row[textColumn].tokens))
    const notes = renderNotes(renderDefault(row[defaultColumn], parseInline), companions)

    return `<li><div class="entry-name">${leading.map(inCode).join('')}${typeLine}</div><div class="entry-text">${text}${notes}</div></li>`
  })

  return `<ul class="entries">${entries.join('')}</ul>`
}
