import type { CSSProperties } from 'react'

// the viewer in the site's own colours, which follow the site's theme
export const viewerTheme = {
  '--btv-background': 'var(--color-ink)',
  '--btv-text': 'var(--color-text)',
  '--btv-muted': 'var(--color-soft)',
  '--btv-line': 'var(--color-line)',
  '--btv-control': 'var(--color-raised)',
  '--btv-control-hover': 'var(--color-line)',
  '--btv-accent': 'var(--color-primary)',
  '--btv-focus': 'var(--color-primary)',
  '--btv-radius': 'var(--radius-control)',
} as CSSProperties
