import type { ReactNode } from 'react'

export function textOf(html: string): string {
  return html.replaceAll(/<[^>]*>/g, '')
}

// the markup of the first element carrying the class, so a test can read one part of it
export function partOf(html: string, className: string): string {
  const start = html.search(new RegExp(`<[a-z]+[^>]*? class="([^"]* )?${className}( [^"]*)?"`))

  if (start === -1) {
    return ''
  }

  const tags = /<(\/?)[a-z]+[^>]*?(\/?)>/g
  let depth = 0

  tags.lastIndex = start

  for (let match = tags.exec(html); match !== null; match = tags.exec(html)) {
    const isClosing = match[1] === '/'
    const isSelfClosing = match[2] === '/' || match[0].startsWith('<img')

    if (isSelfClosing) {
      continue
    }

    depth += isClosing ? -1 : 1

    if (depth === 0) {
      return html.slice(start, match.index + match[0].length)
    }
  }

  return ''
}

type ElementProps = { className?: string; children?: ReactNode; onClick?: () => void }

// walks the elements a component returned, without rendering, to reach a handler
export function elementWithClass(node: ReactNode, className: string): ElementProps | null {
  // stops at the first match, so a later component that holds state is never called outside a render
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = elementWithClass(child, className)

      if (found !== null) {
        return found
      }
    }

    return null
  }

  if (typeof node !== 'object' || node === null || !('props' in node)) {
    return null
  }

  // a component's element only holds its props, so render it to reach the elements it returns
  if ('type' in node && typeof node.type === 'function') {
    const component = node.type as (props: unknown) => ReactNode

    return elementWithClass(component(node.props), className)
  }

  const props = node.props as ElementProps

  if (props.className === className) {
    return props
  }

  return elementWithClass(props.children, className)
}
