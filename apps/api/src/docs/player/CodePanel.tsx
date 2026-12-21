import type { ReactNode } from 'react'

type TokenKind = 'comment' | 'constant' | 'string' | 'keyword' | 'punctuation'

// enough of the language for what code.ts and format-value.ts write, in the colours of the other code on the page
const tokens =
  /(?<comment>\/\*.*?\*\/)|(?<string>`[^`]*`|"[^"]*"|'[^']*')|(?<constant>-?\b\d[\d.]*\b|ReplayViewer)|(?<keyword>\b(?:true|false|null|undefined)\b)|(?<punctuation><|\/>|[{}()[\],?.])/g

const kinds: readonly TokenKind[] = ['comment', 'string', 'constant', 'keyword', 'punctuation']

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

type CodePanelProps = { label: 'Console' | 'page.tsx'; code: string }

// the page script puts the copy button in the head, so the head is markup React leaves alone
const heads = {
  Console: { __html: '<span class="code-label">Console</span>' },
  'page.tsx': { __html: '<span class="code-label">page.tsx</span>' },
}

export function CodePanel({ label, code }: CodePanelProps) {
  return (
    <div className="code-block">
      <div className="code-head" dangerouslySetInnerHTML={heads[label]} />
      <pre className="code">
        <code>{highlight(code)}</code>
      </pre>
    </div>
  )
}
