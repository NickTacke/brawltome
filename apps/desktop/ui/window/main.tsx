import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MainWindow } from './MainWindow'
import { useAccount } from './useAccount'
import { useAppStatus } from './useAppStatus'

const root = document.getElementById('root')

if (!root) {
  throw new Error('start the main window page: its html has no #root element')
}

function MainWindowPage() {
  const app = useAppStatus()
  const { account, accountActions } = useAccount()

  // all three come in within a moment of the page loading; the window stays blank until then
  if (app.status === null || app.settings === null || account === null) {
    return null
  }

  return (
    <MainWindow
      status={app.status}
      settings={app.settings}
      account={account}
      {...accountActions}
      nowMs={app.nowMs}
      onOpenProfile={app.openProfile}
      onResume={app.resumeOverlay}
      onOverlayPositionChange={app.changeOverlayPosition}
      onStartsWithWindowsChange={app.changeStartsWithWindows}
      onUploadsMatchesChange={app.changeUploadsMatches}
      onUploadsCustomRoomsChange={app.changeUploadsCustomRooms}
      onMinimize={app.minimize}
      onClose={app.close}
    />
  )
}

createRoot(root).render(
  <StrictMode>
    <MainWindowPage />
  </StrictMode>,
)
