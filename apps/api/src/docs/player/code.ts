import type { OverlayName } from '@brawltome/replay-viewer'
import { DEFAULT_OVERLAYS, OVERLAY_NAMES } from '@brawltome/replay-viewer'
import type { Settings } from './settings'

const overlaysPerLine = 2

// the overlays that differ from the viewer's own choice, as the page would write them
function overlayEntries(settings: Settings): string[] {
  const changed = OVERLAY_NAMES.filter((name: OverlayName) => settings.overlays[name] !== DEFAULT_OVERLAYS[name])

  return changed.map((name) => `${name}: ${settings.overlays[name]}`)
}

function overlaysProp(entries: string[]): string[] {
  if (entries.length === 0) {
    return []
  }

  if (entries.length <= overlaysPerLine) {
    return [`  defaultOverlays={{ ${entries.join(', ')} }}`]
  }

  const lines: string[] = []

  for (let start = 0; start < entries.length; start += overlaysPerLine) {
    lines.push(`    ${entries.slice(start, start + overlaysPerLine).join(', ')},`)
  }

  return ['  defaultOverlays={{', ...lines, '  }}']
}

// the code that gives a page the viewer as it is set now; what is left at its default isn't in it
export function viewerCode(settings: Settings): string {
  const { moment, camera, speed } = settings

  const props = [
    ...(moment ? ['  ref={viewer}'] : []),
    '  src={src}',
    ...overlaysProp(overlayEntries(settings)),
    ...(camera === 'game' ? [] : [`  defaultCamera="${camera}"`]),
    ...(speed === 1 ? [] : [`  defaultSpeed={${speed}}`]),
  ]

  const element = props.length === 1 ? ['<ReplayViewer src={src} />'] : ['<ReplayViewer', ...props, '/>']

  if (!moment) {
    return element.join('\n')
  }

  const { from, slowMs } = moment.options
  const call = [`viewer.current?.playTo(${moment.step}, {`, `  from: ${from}, slowMs: ${slowMs},`, '})']

  return [...element, '', ...call].join('\n')
}
