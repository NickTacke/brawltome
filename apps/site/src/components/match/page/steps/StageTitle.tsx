import type { ReactNode } from 'react'
import { lettering } from './CallLine'

export function StageTitle({ children }: { children: ReactNode }) {
  return <p className={`text-[max(0.875rem,0.35em)] leading-none font-bold ${lettering}`}>{children}</p>
}
