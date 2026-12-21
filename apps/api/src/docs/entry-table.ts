import type { Token, Tokens } from 'marked'
import { escapeHtml } from './html'

type ParseInline = (tokens: Token[]) => string

// a table of calls is there to look things up in, so it reads as a list of entries
export function isEntryTable(table: Tokens.Table): boolean {
  return table.header[0].text === 'Call'
}

function codesIn(tokens: Token[]): string[] {
  return tokens.filter((token) => token.type === 'codespan').map((token) => ('text' in token ? String(token.text) : ''))
}

function sentence(html: string): string {
  return `<p>${html[0].toUpperCase()}${html.slice(1)}</p>`
}

// one entry per row: the call on the left, or several that share a row, and what it gives on the right
export function renderEntryTable(table: Tokens.Table, parseInline: ParseInline): string {
  const entries = table.rows.map(([calls, text]) => {
    const names = codesIn(calls.tokens).map((name) => `<code>${escapeHtml(name)}</code>`)

    return `<li><div class="entry-name">${names.join('')}</div><div class="entry-text">${sentence(parseInline(text.tokens))}</div></li>`
  })

  return `<ul class="entries">${entries.join('')}</ul>`
}
