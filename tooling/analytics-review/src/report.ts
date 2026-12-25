import type { PeriodValue, ReviewData } from './queries'

export const thresholds = { searchMissRate: 0.15, lcpP75Ms: 2_500 }

const CLIENT_ERROR_THRESHOLD = 10
const DAY_MS = 86_400_000

const pct = (v: number | null) => (v === null ? 'n/a' : `${(v * 100).toFixed(1)}%`)
const ms = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v)} ms`)
const num = (v: number | null) => (v === null ? 'n/a' : String(Math.round(v)))
const cell = (v: string) => v.replaceAll('|', String.raw`\|`)

function ratioDelta({ current, previous }: PeriodValue): string {
  if (current === null || previous === null) {
    return 'n/a'
  }

  const pp = (current - previous) * 100

  return `${pp >= 0 ? '+' : ''}${pp.toFixed(1)} pp`
}

function countDelta({ current, previous }: PeriodValue): string {
  if (current === null || previous === null || previous === 0) {
    return 'n/a'
  }

  const change = ((current - previous) / previous) * 100

  return `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`
}

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) {
    return '_No data._'
  }

  return [tableRow(headers), tableRow(headers.map(() => '---')), ...rows.map(tableRow)].join('\n')
}

function tableRow(cells: string[]): string {
  return `| ${cells.map(cell).join(' | ')} |`
}

function metricTable(rows: Array<[string, PeriodValue, (v: number | null) => string, (p: PeriodValue) => string]>) {
  return table(
    ['Metric', 'Current', 'Previous', 'Change'],
    rows.map(([name, value, format, delta]) => [name, format(value.current), format(value.previous), delta(value)]),
  )
}

function friction(data: ReviewData): string[] {
  const items: string[] = []
  const { searchMissRate } = data

  if (searchMissRate.current !== null && searchMissRate.current > thresholds.searchMissRate) {
    items.push(`Search miss rate ${pct(searchMissRate.current)} (threshold ${pct(thresholds.searchMissRate)})`)
  }

  for (const lcp of data.lcpP75Ms) {
    if (lcp.value > thresholds.lcpP75Ms) {
      items.push(
        `${lcp.route} (${lcp.device}) LCP p75 ${Math.round(lcp.value)} ms (threshold ${thresholds.lcpP75Ms} ms)`,
      )
    }
  }

  for (const error of data.clientErrors) {
    if (error.count >= CLIENT_ERROR_THRESHOLD) {
      items.push(`Client errors: ${error.kind} on ${error.route} x${Math.round(error.count)}`)
    }
  }

  return items
}

function day(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function buildReport(data: ReviewData, meta: { days: number; end: Date }): string {
  const start = new Date(meta.end.getTime() - meta.days * DAY_MS)
  const items = friction(data)

  const sections = [
    `# BrawlTome analytics review\n\n${day(start)} to ${day(meta.end)} (${meta.days} days), compared with the previous ${meta.days} days.`,
    `## Top friction\n\n${items.length ? items.map((i) => `- ${i}`).join('\n') : 'None above thresholds.'}`,
    `## Find\n\n${metricTable([
      ['Searches', data.searches, num, countDelta],
      ['Search miss rate', data.searchMissRate, pct, ratioDelta],
      ['Alias selection share', data.aliasSelectionShare, pct, ratioDelta],
    ])}\n\nTop no-result queries:\n\n${table(
      ['Query', 'Count'],
      data.topMissQueries.map((q) => [q.query, num(q.count)]),
    )}`,
    `## Fresh\n\n${metricTable([['Background refreshes', data.backgroundRefreshes, num, countDelta]])}`,
    `## Fast\n\nLCP p75 by route and device:\n\n${table(
      ['Route', 'Device', 'LCP p75'],
      data.lcpP75Ms.map((l) => [l.route, l.device, ms(l.value)]),
    )}`,
    `## Broken\n\nClient errors:\n\n${table(
      ['Kind', 'Route', 'Count'],
      data.clientErrors.map((e) => [e.kind, e.route, num(e.count)]),
    )}`,
    `## Usage\n\nPageviews by route:\n\n${table(
      ['Route', 'Pageviews'],
      data.pageviewsByRoute.map((p) => [p.route, num(p.count)]),
    )}\n\nTop referrers:\n\n${table(
      ['Domain', 'Pageviews'],
      data.referrers.map((r) => [r.domain, num(r.count)]),
    )}\n\nDaily unique visitors:\n\n${table(
      ['Day', 'Visitors'],
      data.dailyUniques.map((u) => [u.day, num(u.count)]),
    )}`,
    `## Name verification\n\n${table(
      ['Tier', 'Backlog'],
      data.verificationBacklog.map((b) => [b.tier, num(b.value)]),
    )}`,
  ]

  return `${sections.join('\n\n')}\n`
}
