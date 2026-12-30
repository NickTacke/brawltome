import { getCurrentWindow } from '@tauri-apps/api/window'
import { useCallback, useEffect, useState } from 'react'
import { ask, follow } from './app-bridge'
import type { AppStatus, OverlayPosition, Settings } from './app-status'

export type AppStatusState = {
  status: AppStatus | null
  settings: Settings | null
  nowMs: number
  openProfile: (brawlhallaId: number) => void
  resumeOverlay: () => void
  changeOverlayPosition: (position: OverlayPosition) => void
  changeStartsWithWindows: (isEnabled: boolean) => void
  changeUploadsMatches: (isEnabled: boolean) => void
  changeUploadsCustomRooms: (isEnabled: boolean) => void
  minimize: () => void
  close: () => void
}

// the clock is read when something changes or the window gets focus, so nothing ticks while the window sits there
export function useAppStatus(): AppStatusState {
  const [status, setStatus] = useState<AppStatus | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const showStatus = useCallback((next: AppStatus) => {
    setNowMs(Date.now())
    setStatus(next)
  }, [])

  // a refused call leaves the settings as they were
  const keepSettings = useCallback((saved: Settings | null) => {
    if (saved !== null) {
      setSettings(saved)
    }
  }, [])

  useEffect(() => follow<AppStatus>('app://status', 'get_app_status', showStatus), [showStatus])
  useEffect(() => readTheClockOnFocus(setNowMs), [])

  useEffect(() => {
    void ask<Settings>('get_settings').then(keepSettings)
  }, [keepSettings])

  const openProfile = useCallback((brawlhallaId: number) => {
    void ask('open_player_profile', { brawlhallaId })
  }, [])

  const resumeOverlay = useCallback(() => {
    void ask('set_overlay_paused', { isPaused: false })
  }, [])

  const changeOverlayPosition = useCallback(
    (position: OverlayPosition) => {
      void ask<Settings>('set_overlay_position', { position }).then(keepSettings)
    },
    [keepSettings],
  )

  const changeStartsWithWindows = useCallback(
    (isEnabled: boolean) => {
      void ask<Settings>('set_starts_with_windows', { isEnabled }).then(keepSettings)
    },
    [keepSettings],
  )

  const changeUploadsMatches = useCallback(
    (isEnabled: boolean) => {
      void ask<Settings>('set_uploads_matches', { isEnabled }).then(keepSettings)
    },
    [keepSettings],
  )

  const changeUploadsCustomRooms = useCallback(
    (isEnabled: boolean) => {
      void ask<Settings>('set_uploads_custom_rooms', { isEnabled }).then(keepSettings)
    },
    [keepSettings],
  )

  const minimize = useCallback(() => {
    getCurrentWindow()
      .minimize()
      .catch((error: unknown) => console.warn('minimise the main window:', error))
  }, [])

  const close = useCallback(() => {
    void ask('close_main_window')
  }, [])

  return {
    status,
    settings,
    nowMs,
    openProfile,
    resumeOverlay,
    changeOverlayPosition,
    changeStartsWithWindows,
    changeUploadsMatches,
    changeUploadsCustomRooms,
    minimize,
    close,
  }
}

function readTheClockOnFocus(setNowMs: (nowMs: number) => void): () => void {
  const update = () => setNowMs(Date.now())

  window.addEventListener('focus', update)

  return () => window.removeEventListener('focus', update)
}
