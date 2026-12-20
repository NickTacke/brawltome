export type Sample = { metric: Record<string, string>; value: number }

export type GrafanaApi = {
  promInstant(query: string, time: Date): Promise<Sample[]>
  lokiInstant(query: string, time: Date): Promise<Sample[]>
}

export function createGrafanaApi(baseUrl: string, password: string): GrafanaApi {
  const root = baseUrl.replace(/\/+$/, '')
  const authorization = `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`

  async function instant(path: string, query: string, time: string): Promise<Sample[]> {
    const url = `${root}${path}?${new URLSearchParams({ query, time })}`
    const response = await fetch(url, { headers: { authorization } })

    if (!response.ok) {
      throw new Error(`Grafana query failed with HTTP ${response.status} for ${path}`)
    }

    const body: unknown = await response.json()

    return samplesOf(body)
  }

  return {
    promInstant: (query, time) =>
      instant('/api/datasources/proxy/uid/prometheus/api/v1/query', query, String(Math.floor(time.getTime() / 1000))),
    lokiInstant: (query, time) =>
      instant('/api/datasources/proxy/uid/loki/loki/api/v1/query', query, `${BigInt(time.getTime()) * 1_000_000n}`),
  }
}

function samplesOf(body: unknown): Sample[] {
  if (!isRecord(body) || !isRecord(body.data) || !Array.isArray(body.data.result)) {
    return []
  }

  const rows: unknown[] = body.data.result

  return rows.flatMap(sampleOf)
}

// a row is { metric: { label: value }, value: [time, "number"] }
function sampleOf(row: unknown): Sample[] {
  if (!isRecord(row) || !Array.isArray(row.value)) {
    return []
  }

  const value: unknown[] = row.value

  return [{ metric: labelsOf(row.metric), value: Number(value[1]) }]
}

function labelsOf(metric: unknown): Record<string, string> {
  if (!isRecord(metric)) {
    return {}
  }

  const labels = Object.entries(metric).filter((entry): entry is [string, string] => typeof entry[1] === 'string')

  return Object.fromEntries(labels)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
