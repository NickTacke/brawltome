import { escapeHtml } from './markdown'

// the sidebar's method column is narrow, so the one long method is cut there
const shortLabels: Record<string, string> = { DELETE: 'DEL' }

// one look for a method wherever it shows: sidebar, endpoint heading, endpoint lists and search
export function renderMethod(method: string, length: 'full' | 'short' = 'full'): string {
  const label = length === 'short' ? (shortLabels[method] ?? method) : method

  return `<span class="method method-${escapeHtml(method.toLowerCase())}">${escapeHtml(label)}</span>`
}
