import { useState } from 'react'
import { CodePanel } from './CodePanel'
import { ControlPanel } from './ControlPanel'
import { viewerCode } from './code'
import type { Moment, Settings } from './settings'
import { defaultSettings } from './settings'
import { useViewerOnDemand, ViewerStage } from './ViewerStage'

// the viewer's page: the match, what a page can set about it, and the code for that
export function Player() {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const onDemand = useViewerOnDemand()

  // the code shows the call for a moment until the reader sets something else
  const change = (changed: Partial<Settings>) => {
    setSettings((current) => ({ ...current, moment: undefined, ...changed }))
    onDemand.start()
  }

  const watch = (moment: Moment) => {
    change({ moment, speed: 1 })
    onDemand.run((viewer) => void viewer.playTo(moment.step, moment.options))
  }

  return (
    <div className="player">
      <ViewerStage
        onDemand={onDemand}
        viewer={{
          overlays: settings.overlays,
          onOverlaysChange: (overlays) => change({ overlays }),
          camera: settings.camera,
          onCameraChange: (camera) => change({ camera }),
          speed: settings.speed,
          onSpeedChange: (speed) => change({ speed }),
        }}
      />
      <ControlPanel settings={settings} onChange={change} onWatch={watch} />
      <CodePanel label="page.tsx" code={viewerCode(settings)} />
    </div>
  )
}
