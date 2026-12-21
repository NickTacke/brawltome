import type { Tokens } from 'marked'
import { Marked, Renderer } from 'marked'
import type { HighlighterCore } from 'shiki/core'
import { createCssVariablesTheme, createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { isEntryTable, renderEntryTable } from './entry-table'
import { stillAt } from './stills'

export type Heading = { id: string; text: string }

export type RenderedMarkdown = { html: string; headings: Heading[] }

export type MarkdownRenderer = (markdown: string) => RenderedMarkdown

export type Markdown = { block: MarkdownRenderer; inline: (markdown: string) => string }

const highlightTheme = createCssVariablesTheme({ name: 'docs', variablePrefix: '--code-', fontStyle: false })

const languageAliases: Record<string, string> = { ts: 'typescript', sh: 'shellscript', shell: 'shellscript' }

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll(/&[a-z]+;/g, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '')
}

function stripTags(html: string): string {
  return html
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
}

async function createHighlighter(): Promise<HighlighterCore> {
  return createHighlighterCore({
    themes: [highlightTheme],
    langs: [
      import('shiki/langs/typescript.mjs'),
      import('shiki/langs/tsx.mjs'),
      import('shiki/langs/json.mjs'),
      import('shiki/langs/shellscript.mjs'),
      import('shiki/langs/css.mjs'),
    ],
    engine: createJavaScriptRegexEngine(),
  })
}

function highlight(highlighter: HighlighterCore, code: string, language: string): string {
  const name = languageAliases[language] ?? language
  const isKnown = highlighter.getLoadedLanguages().includes(name)

  if (!isKnown) {
    return `<pre class="code"><code>${escapeHtml(code)}</code></pre>`
  }

  return highlighter
    .codeToHtml(code, { lang: name, theme: 'docs' })
    .replace('<pre class="shiki docs"', '<pre class="code"')
}

// a fence's first word is its language; words after it replace the language as the label: ```sh curl
function renderCodeBlock(highlighter: HighlighterCore, code: string, info: string | undefined): string {
  const [language = '', ...labelWords] = (info ?? '').split(' ')
  const label = labelWords.join(' ') || language

  return `<div class="code-block"><div class="code-head"><span class="code-label">${escapeHtml(label)}</span></div>${highlight(highlighter, code, language)}</div>\n`
}

export function renderHeading(depth: number, id: string, html: string): string {
  const anchor = `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>`

  return `<h${depth} id="${id}">${html} ${anchor}</h${depth}>\n`
}

// the size keeps the picture's place on the page while it loads
function renderStill(address: string, description: string): string {
  const { path, width, height } = stillAt(address)

  return `<img src="${path}" alt="${escapeHtml(description)}" width="${width}" height="${height}" loading="lazy" decoding="async">`
}

// links in the package READMEs point at npm and at these docs; on this site they point at its own pages
function createMarked(highlighter: HighlighterCore, linkTargets: Record<string, string>, headings: Heading[]): Marked {
  const renderer = {
    code({ text, lang }: Tokens.Code) {
      return renderCodeBlock(highlighter, text, lang)
    },
    heading(this: Renderer, { tokens, depth }: Tokens.Heading) {
      const html = this.parser.parseInline(tokens)
      const text = stripTags(html)
      const id = slugify(text)

      if (depth === 1) {
        return `<h1>${html}</h1>\n`
      }

      if (depth === 2) {
        headings.push({ id, text })
      }

      return renderHeading(depth, id, html)
    },
    table(this: Renderer, token: Tokens.Table) {
      if (isEntryTable(token)) {
        return renderEntryTable(token, (tokens) => this.parser.parseInline(tokens))
      }

      const html = String(Renderer.prototype.table.call(this, token))
      const pictureClass = html.includes('<img ') ? ' table-pictures' : ''

      return `<div class="table${pictureClass}">${html}</div>`
    },
    image({ href, text }: Tokens.Image) {
      return renderStill(href, text)
    },
    link(this: Renderer, { href, tokens }: Tokens.Link) {
      const target = linkTargets[href] ?? href

      return `<a href="${escapeHtml(target)}">${this.parser.parseInline(tokens)}</a>`
    },
  }

  return new Marked({ gfm: true, renderer })
}

function createRenderer(highlighter: HighlighterCore, linkTargets: Record<string, string>): MarkdownRenderer {
  return (markdown) => {
    const headings: Heading[] = []
    const html = createMarked(highlighter, linkTargets, headings).parse(markdown, { async: false })

    return { html, headings }
  }
}

export async function createMarkdown(linkTargets: Record<string, string>): Promise<Markdown> {
  const highlighter = await createHighlighter()
  const inlineMarked = new Marked({ gfm: true })

  return {
    block: createRenderer(highlighter, linkTargets),
    inline: (markdown) => inlineMarked.parseInline(markdown, { async: false }),
  }
}
