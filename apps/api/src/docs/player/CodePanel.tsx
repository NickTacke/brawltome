import type { ReactNode } from 'react'

type TokenKind = 'constant' | 'string' | 'keyword' | 'punctuation'

// enough of the language for the few lines code.ts writes, in the colours of the other code on the page
const tokens =
  /(?<string>`[^`]*`|"[^"]*")|(?<constant>\b\d[\d.]*\b|ReplayViewer)|(?<keyword>\b(?:true|false)\b)|(?<punctuation><|\/>|[{}(),?.])/g

const kinds: readonly TokenKind[] = ['string', 'constant', 'keyword', 'punctuation']

function highlight(code: string): ReactNode[] {
  const parts: ReactNode[] = []
  let end = 0

  for (const match of code.matchAll(tokens)) {
    const kind = kinds.find((candidate) => match.groups?.[candidate] !== undefined)

    parts.push(
      code.slice(end, match.index),
      <span key={match.index} style={{ color: `var(--code-token-${kind})` }}>
        {match[0]}
      </span>,
    )

    end = match.index + match[0].length
  }

  return [...parts, code.slice(end)]
}

// the page script puts the copy button in the head, so the head is markup React leaves alone
const head = { __html: '<span class="code-label">page.tsx</span>' }

export function CodePanel({ code }: { code: string }) {
  return (
    <div className="code-block">
      <div className="code-head" dangerouslySetInnerHTML={head} />
      <pre className="code">
        <code>{highlight(code)}</code>
      </pre>
    </div>
  )
}
