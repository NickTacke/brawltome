import type { CareerWeaponUsageInputContract } from '@brawltome/contracts'
import type { Metadata } from 'next'
import { CareerWeaponUsage, CareerWeaponUsageLoadError } from '@/components/statistics/CareerWeaponUsage'
import type { CareerWeaponUsageSearchParams } from '@/components/statistics/filters'
import { parseCareerWeaponUsageFilters } from '@/components/statistics/filters'
import { webTelemetry } from '@/lib/telemetry'
import { getServerTrpc } from '@/lib/trpc-server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Career Weapon Usage',
  description: 'Validated career weapon-held observations from the BrawlTome Observed Cohort.',
}

interface PageProps {
  searchParams: Promise<CareerWeaponUsageSearchParams>
}

async function loadCareerWeaponUsage(filters: CareerWeaponUsageInputContract) {
  try {
    const trpc = await getServerTrpc()

    return await Promise.allSettled([
      trpc.statistics.careerWeaponUsage.query(filters),
      trpc.statistics.careerWeaponUsageHistory.query(filters),
    ])
  } catch (error) {
    webTelemetry.logger.error('web.statistics.career_weapon_usage.setup_failed', error)

    return null
  }
}

export default async function Page({ searchParams }: PageProps) {
  const filters = parseCareerWeaponUsageFilters(await searchParams)
  const results = await loadCareerWeaponUsage(filters)

  if (!results) {
    return <CareerWeaponUsageLoadError filters={filters} />
  }

  const [viewResult, historyResult] = results

  if (viewResult.status === 'rejected') {
    webTelemetry.logger.error('web.statistics.career_weapon_usage.load_failed', viewResult.reason)

    return <CareerWeaponUsageLoadError filters={filters} />
  }

  if (historyResult.status === 'rejected') {
    webTelemetry.logger.error('web.statistics.career_weapon_usage_history.load_failed', historyResult.reason)
  }

  return (
    <CareerWeaponUsage
      view={viewResult.value}
      history={historyResult.status === 'fulfilled' ? historyResult.value : undefined}
      historyError={historyResult.status === 'rejected' ? 'The snapshot history request failed.' : undefined}
    />
  )
}
