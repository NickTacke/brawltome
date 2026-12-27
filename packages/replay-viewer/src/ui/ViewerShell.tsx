import type { CSSProperties, ReactNode, Ref } from 'react'
import { useState } from 'react'
import { pageKeyHandlers } from '../hooks/page-keys'
import { useElementHeight } from '../hooks/use-element-height'
import { VIEWER_CSS } from './styles'

type ViewerShellProps = {
  rootRef?: Ref<HTMLDivElement>
  stageRef?: Ref<HTMLDivElement>
  className: string | undefined
  style: CSSProperties | undefined
  aspectRatio: number
  // half the height, for a frame that will never show a match
  isCompact?: boolean
  stage: ReactNode
  bar: ReactNode
  // in fullscreen the bar and the page's content lie over the stage, and go while nobody touches anything
  isIdle?: boolean
  // they are back, but the press that did it isn't over
  isWaking?: boolean
  // the page's own content under the bar, inside the frame, so it goes fullscreen with the viewer
  children?: ReactNode
}

type ShellStyle = CSSProperties & { '--btv-reserved': string; '--btv-shape': number }

// the viewer's frame, the same size in every state, so the page never moves when the replay arrives
export function ViewerShell(props: ViewerShellProps) {
  const className = props.className ? `btv ${props.className}` : 'btv'
  const isCompact = props.isCompact ?? false
  // the bar and the page's content, measured together so a restyled bar or content that comes later still fits
  const [under, setUnder] = useState<HTMLDivElement | null>(null)
  const underHeightPx = useElementHeight(under)

  // what lies over the stage's bottom in fullscreen, for anything on the stage that has to stay clear of it
  const rootStyle: ShellStyle = {
    ...props.style,
    '--btv-reserved': `${underHeightPx}px`,
    '--btv-shape': props.aspectRatio,
  }

  return (
    <div
      ref={props.rootRef}
      className={className}
      style={rootStyle}
      data-idle={props.isIdle ?? false}
      data-waking={props.isWaking ?? false}
    >
      <style>{VIEWER_CSS}</style>
      <div
        ref={props.stageRef}
        className="btv-stage"
        data-compact={isCompact}
        style={{ aspectRatio: String(isCompact ? props.aspectRatio * 2 : props.aspectRatio) }}
      >
        {props.stage}
      </div>
      <div ref={setUnder} className="btv-under">
        {props.bar}
        {props.children ? (
          <div className="btv-page" {...pageKeyHandlers}>
            {props.children}
          </div>
        ) : null}
      </div>
    </div>
  )
}
