import { useState } from 'react'
import type { Account } from '../window/account'
import type { AppStatus, Settings } from '../window/app-status'
import { MainWindow } from '../window/MainWindow'
import { appStatusFixture, fixtureNowMs, signedInAccount, windowVariantCells } from './window-fixtures'

// ?page=window&status=<fixture> draws one fixture where the app opens the window, bottom right of a 1080p desktop;
// &status=variants draws the states side by side
export function WindowPreview({ status }: { status: string }) {
  if (status === 'variants') {
    return <VariantsSheet />
  }

  const fixture = appStatusFixture(status)

  if (fixture === null) {
    return <p className="preview-missing">No fixture named app-status-{status}.json</p>
  }

  return (
    <div className="preview-desktop">
      <PreviewWindow status={fixture} account={signedInAccount} nowMs={fixtureNowMs(fixture)} />
      <div className="preview-taskbar">
        <span className="preview-tray-icon" />
        <span className="preview-clock">21:42</span>
      </div>
    </div>
  )
}

const previewAccountActions = {
  onSignIn: () => console.info('sign in'),
  onCancelSignIn: () => console.info('cancel the sign-in'),
  onSignOut: () => console.info('sign out'),
}

function VariantsSheet() {
  return (
    <div className="preview-window-sheet">
      {windowVariantCells().map((cell) => (
        <div className="preview-cell" key={cell.title}>
          <h2>{cell.title}</h2>
          <PreviewWindow status={cell.status} account={cell.account} nowMs={cell.nowMs} />
        </div>
      ))}
    </div>
  )
}

type PreviewWindowProps = { status: AppStatus; account: Account; nowMs: number }

// the picker and the toggle work in the preview; nothing is saved
function PreviewWindow({ status, account, nowMs }: PreviewWindowProps) {
  const [settings, setSettings] = useState<Settings>({
    overlayPosition: 'middleRight',
    startsWithWindows: true,
    uploadsMatches: true,
    uploadsCustomRooms: false,
  })

  return (
    <MainWindow
      status={status}
      settings={settings}
      account={account}
      {...previewAccountActions}
      nowMs={nowMs}
      onOpenProfile={(brawlhallaId) => console.info(`open profile ${brawlhallaId}`)}
      onResume={() => console.info('resume the overlay')}
      onOverlayPositionChange={(overlayPosition) => setSettings({ ...settings, overlayPosition })}
      onStartsWithWindowsChange={(startsWithWindows) => setSettings({ ...settings, startsWithWindows })}
      onUploadsMatchesChange={(uploadsMatches) => setSettings({ ...settings, uploadsMatches })}
      onUploadsCustomRoomsChange={(uploadsCustomRooms) => setSettings({ ...settings, uploadsCustomRooms })}
      onMinimize={() => console.info('minimise')}
      onClose={() => console.info('close')}
    />
  )
}
