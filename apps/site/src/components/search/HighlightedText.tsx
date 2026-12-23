// always the same elements around the text. a browser that translates the page moves bare text into elements of its own,
// and react then fails on removing it, which takes the whole page down. a name isn't for translating anyway
export function HighlightedText({ text, query }: { text: string; query: string }) {
  const term = query.trim()
  const start = text.toLowerCase().indexOf(term.toLowerCase())
  const isFound = start >= 0 && term.length > 0
  const from = isFound ? start : 0
  const to = isFound ? start + term.length : text.length

  return (
    <span translate="no">
      <span className="text-text">{text.slice(0, from)}</span>
      <span>{text.slice(from, to)}</span>
      <span className="text-text">{text.slice(to)}</span>
    </span>
  )
}
