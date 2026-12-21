import type { IconNode } from 'lucide'
import { Blocks, Braces, Cable, FileJson, House, MonitorPlay, Search, SquarePlay } from 'lucide'
import { escapeHtml } from './markdown'

const icons = {
  overview: House,
  guide: MonitorPlay,
  area: Braces,
  'api-client': Cable,
  'replay-viewer': SquarePlay,
  'replay-core': Blocks,
  openapi: FileJson,
  search: Search,
} satisfies Record<string, IconNode>

export type IconName = keyof typeof icons

function renderAttributes(attributes: Record<string, string | number | undefined>): string {
  return Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`)
    .join('')
}

// drawn in the text colour, so an icon follows its link's hover and current states
export function renderIcon(name: IconName): string {
  const shapes = icons[name].map(([tag, attributes]) => `<${tag}${renderAttributes(attributes)}/>`).join('')

  return `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`
}
