import '../shared/tokens.css'
import '../shared/banner.css'
import './window.css'
import { AccountRow } from './AccountRow'
import type { Account, AccountActions } from './account'
import type { AppStatus, Settings } from './app-status'
import { MatchUsageLine } from './MatchUsageLine'
import { RecentMatches } from './RecentMatches'
import type { SettingsActions } from './SettingsSection'
import { SettingsSection, ToggleRow } from './SettingsSection'
import { SignInPanel } from './SignInPanel'
import { StandingHeader } from './StandingHeader'
import { StatusSection } from './StatusSection'
import { statusLines } from './status-format'
import { TitleBar } from './TitleBar'

export type MainWindowProps = AccountActions &
  SettingsActions & {
    status: AppStatus
    settings: Settings
    account: Account
    nowMs: number
    onOpenProfile: (brawlhallaId: number) => void
    onResume: () => void
    onMinimize: () => void
    onClose: () => void
  }

export function MainWindow(props: MainWindowProps) {
  const { status, settings, account, nowMs, onMinimize, onClose } = props

  if (account.state !== 'signedIn') {
    return (
      <div className="window is-signed-out">
        <TitleBar onMinimize={onMinimize} onClose={onClose} />
        <SignInPanel account={account} onSignIn={props.onSignIn} onCancelSignIn={props.onCancelSignIn} />
        <section className="settings">
          <ToggleRow label="Upload my matches" isOn={settings.uploadsMatches} onChange={props.onUploadsMatchesChange} />
        </section>
      </div>
    )
  }

  return (
    <div className="window">
      <TitleBar onMinimize={onMinimize} onClose={onClose} />
      <StandingHeader status={status} nowMs={nowMs} />
      <StatusSection lines={statusLines(status)} onResume={props.onResume} />
      <RecentMatches matches={status.recentMatches} nowMs={nowMs} onOpenProfile={props.onOpenProfile} />
      {status.lastMatchUsage !== null && <MatchUsageLine usage={status.lastMatchUsage} />}
      <SettingsSection
        settings={settings}
        onOverlayPositionChange={props.onOverlayPositionChange}
        onStartsWithWindowsChange={props.onStartsWithWindowsChange}
        onUploadsMatchesChange={props.onUploadsMatchesChange}
        onUploadsCustomRoomsChange={props.onUploadsCustomRoomsChange}
      >
        <AccountRow name={account.name} onSignOut={props.onSignOut} />
      </SettingsSection>
    </div>
  )
}
