import type { GrafanaApi, Sample } from './grafana'

export type PeriodValue = { current: number | null; previous: number | null }
export type ReviewData = {
  searchMissRate: PeriodValue
  searches: PeriodValue
  aliasSelectionShare: PeriodValue
  backgroundRefreshes: PeriodValue // background V0 refreshes the freshness planner enqueued
  lcpP75Ms: Array<{ route: string; device: string; value: number }>
  clientErrors: Array<{ kind: string; route: string; count: number }>
  topMissQueries: Array<{ query: string; count: number }>
  pageviewsByRoute: Array<{ route: string; count: number }>
  referrers: Array<{ domain: string; count: number }>
  dailyUniques: Array<{ day: string; count: number }>
  verificationBacklog: Array<{ tier: string; value: number }>
}

const DAY_MS = 86_400_000
const byValueDesc = (a: Sample, b: Sample) => b.value - a.value
const label = (sample: Sample, key: string) => sample.metric[key] ?? ''

function counts<T>(rows: Sample[], map: (row: Sample) => T): T[] {
  const finiteRows = rows.filter((row) => Number.isFinite(row.value))

  return finiteRows.sort(byValueDesc).map(map)
}

function ratio(numerator: string, denominator: string): string {
  return `sum(${numerator}) / clamp_min(sum(${denominator}), 1e-9)`
}

export async function collectReview(api: GrafanaApi, days: number, end: Date): Promise<ReviewData> {
  const w = `${days}d`
  const start = new Date(end.getTime() - days * DAY_MS)

  const first = async (query: string, time: Date): Promise<number | null> => {
    const [sample] = await api.promInstant(query, time)

    return sample && Number.isFinite(sample.value) ? sample.value : null
  }

  const period = async (query: string): Promise<PeriodValue> => {
    const [current, previous] = await Promise.all([first(query, end), first(query, start)])

    return { current, previous }
  }

  const prom = (query: string) => api.promInstant(query, end)
  const loki = (query: string) => api.lokiInstant(query, end)

  // complete UTC days only: each is evaluated at the end of that day (the next UTC midnight) over a [1d] window
  const todayStart = Math.floor(end.getTime() / DAY_MS) * DAY_MS
  const dayEnds = Array.from({ length: days }, (_, i) => new Date(todayStart - i * DAY_MS)).reverse()

  const [
    searchMissRate,
    searches,
    aliasSelectionShare,
    backgroundRefreshes,
    lcp,
    clientErrors,
    topMiss,
    pageviews,
    referrers,
    uniques,
    backlog,
  ] = await Promise.all([
    period(
      ratio(
        `increase(analytics_searches_total{outcome="miss"}[${w}])`,
        `increase(analytics_searches_total{outcome=~"hit|miss"}[${w}])`,
      ),
    ),
    period(`sum(increase(analytics_searches_total[${w}]))`),
    period(
      ratio(
        `increase(analytics_search_selections_total{via_alias="true"}[${w}])`,
        `increase(analytics_search_selections_total[${w}])`,
      ),
    ),
    period(`sum(increase(freshness_refreshes_total{outcome="enqueued"}[${w}]))`),
    prom(
      `histogram_quantile(0.75, sum by (le, route, device) (increase(analytics_web_vitals_bucket{name="LCP"}[${w}])))`,
    ),
    prom(`sum by (kind, route) (increase(analytics_client_errors_total[${w}]))`),
    loki(
      `topk(25, sum by (attributes_query) (count_over_time({service_name=~"web|api"} |= "analytics.search.performed" | json | event="analytics.search.performed" | attributes_results="0" [${w}])))`,
    ),
    prom(`sum by (route) (increase(analytics_pageviews_total[${w}]))`),
    loki(
      `topk(20, sum by (attributes_referrerDomain) (count_over_time({service_name=~"web|api"} |= "analytics.pageview" | json | event="analytics.pageview" | attributes_referrerDomain!="" [${w}])))`,
    ),
    Promise.all(
      dayEnds.map(async (time) => {
        const [sample] = await api.lokiInstant(
          `count(sum by (attributes_visitorKey) (count_over_time({service_name=~"web|api"} |= "analytics.pageview" | json | event="analytics.pageview" [1d])))`,
          time,
        )

        return { day: new Date(time.getTime() - DAY_MS).toISOString().slice(0, 10), count: sample?.value ?? 0 }
      }),
    ),
    prom('sum by (tier) (player_name_verification_backlog)'),
  ])

  return {
    searchMissRate,
    searches,
    aliasSelectionShare,
    backgroundRefreshes,
    lcpP75Ms: counts(lcp, (r) => ({ route: label(r, 'route'), device: label(r, 'device'), value: r.value })),
    clientErrors: counts(clientErrors, (r) => ({ kind: label(r, 'kind'), route: label(r, 'route'), count: r.value })),
    topMissQueries: counts(topMiss, (r) => ({ query: label(r, 'attributes_query'), count: r.value })),
    pageviewsByRoute: counts(pageviews, (r) => ({ route: label(r, 'route'), count: r.value })),
    referrers: counts(referrers, (r) => ({ domain: label(r, 'attributes_referrerDomain'), count: r.value })),
    dailyUniques: uniques,
    verificationBacklog: counts(backlog, (r) => ({ tier: label(r, 'tier'), value: r.value })),
  }
}
