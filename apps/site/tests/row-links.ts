// where a click on an empty part of each row goes. a stretched link only stays inside a row that is relative
export function rowLinks(html: string): string[] {
  const rows = [...html.matchAll(/<tr[^>]*class="[^"]*\brelative\b[^"]*"[^>]*>(.*?)<\/tr>/g)]

  return rows.flatMap(([, cells = '']) =>
    [...cells.matchAll(/<a[^>]*>/g)]
      .map(([link]) => link)
      .filter((link) => link.includes('after:absolute after:inset-0'))
      .map((link) => link.match(/href="([^"]*)"/)?.[1] ?? ''),
  )
}
