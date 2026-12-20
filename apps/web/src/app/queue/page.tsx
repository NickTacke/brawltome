import type { LeaderboardRecentActivityOutput } from '@brawltome/contracts'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { QueueLoadError, QueueView } from '@/components/Queue'
import type { QueueFilters, QueueSearchParams } from '@/components/Queue/utils'
import {
  PAGE_SIZE,
  parseQueuePreference,
  parseQueueSearchParams,
  QUEUE_PREFERENCE_COOKIE,
} from '@/components/Queue/utils'
import { webTelemetry } from '@/lib/telemetry'
import { getServerTrpc } from '@/lib/trpc-server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Queue',
  description: 'Recent ranked activity inferred from leaderboard changes.',
}

interface PageProps {
  searchParams: Promise<QueueSearchParams>
}

async function loadRecentActivity(filters: QueueFilters): Promise<LeaderboardRecentActivityOutput | null> {
  try {
    const trpc = await getServerTrpc()

    return await trpc.leaderboard.recentActivity.query({
      mode: filters.mode,
      region: filters.region,
      page: filters.page,
      pageSize: PAGE_SIZE,
      snapshotId: filters.snapshotId,
    })
  } catch (error) {
    webTelemetry.logger.error('web.queue.load_failed', error, { mode: filters.mode, region: filters.region })

    return null
  }
}

export default async function Page({ searchParams }: PageProps) {
  const [params, cookieStore] = await Promise.all([searchParams, cookies()])
  const remembered = parseQueuePreference(cookieStore.get(QUEUE_PREFERENCE_COOKIE)?.value)
  const filters = parseQueueSearchParams(params, remembered)
  const view = await loadRecentActivity(filters)

  if (!view) {
    return <QueueLoadError filters={filters} />
  }

  return <QueueView view={view} filters={filters} />
}
