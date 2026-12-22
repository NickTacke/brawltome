import type { CSSProperties } from 'react'

// the viewer in the site's own colours, which follow the site's theme, with its menus as the site's dropdowns
export const viewerTheme = {
  fontSize: '0.875rem',
  '--btv-background': 'var(--color-ink)',
  '--btv-text': 'var(--color-text)',
  '--btv-muted': 'var(--color-soft)',
  '--btv-line': 'var(--color-line)',
  '--btv-control': 'var(--color-ink)',
  '--btv-control-hover': 'var(--color-raised)',
  '--btv-accent': 'var(--color-primary)',
  '--btv-focus': 'var(--color-primary)',
  '--btv-radius': 'var(--radius-control)',
} as CSSProperties
