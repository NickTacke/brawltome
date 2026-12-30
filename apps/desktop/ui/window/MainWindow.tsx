import '../shared/tokens.css'
import '../shared/banner.css'
import './window.css'
import type { AccountActions } from './AccountRow'
import { AccountRow } from './AccountRow'
import type { Account } from './account'
import type { AppStatus, OverlayPosition, Settings } from './app-status'
import { MatchUsageLine } from './MatchUsageLine'
import { RecentMatches } from './RecentMatches'
import { SettingsSection } from './SettingsSection'
import { StandingHeader } from './StandingHeader'
import { StatusSection } from './StatusSection'
import { statusLines } from './status-format'
import { TitleBar } from './TitleBar'

export type MainWindowProps = {
  status: AppStatus
  settings: Settings
  account: Account
  accountActions: AccountActions
  nowMs: number
  onOpenProfile: (brawlhallaId: number) => void
  onResume: () => void
  onOverlayPositionChange: (position: OverlayPosition) => void
  onStartsWithWindowsChange: (isOn: boolean) => void
  onMinimize: () => void
  onClose: () => void
}

export function MainWindow({
  status,
  settings,
  account,
  accountActions,
  nowMs,
  onOpenProfile,
  onResume,
  onOverlayPositionChange,
  onStartsWithWindowsChange,
  onMinimize,
  onClose,
}: MainWindowProps) {
  return (
    <div className="window">
      <TitleBar onMinimize={onMinimize} onClose={onClose} />
      <StandingHeader status={status} nowMs={nowMs} />
      <StatusSection lines={statusLines(status)} onResume={onResume} />
      <RecentMatches matches={status.recentMatches} nowMs={nowMs} onOpenProfile={onOpenProfile} />
      {status.lastMatchUsage !== null && <MatchUsageLine usage={status.lastMatchUsage} />}
      <SettingsSection
        settings={settings}
        onOverlayPositionChange={onOverlayPositionChange}
        onStartsWithWindowsChange={onStartsWithWindowsChange}
      >
        <AccountRow account={account} {...accountActions} />
      </SettingsSection>
    </div>
  )
}
