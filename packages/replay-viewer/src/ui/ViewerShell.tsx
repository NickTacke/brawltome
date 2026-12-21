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
  stage: ReactNode
  bar: ReactNode
  // the page's own content under the bar, inside the frame, so it goes fullscreen with the viewer
  children?: ReactNode
}

type ShellStyle = CSSProperties & { '--btv-reserved': string }

// the viewer's frame, the same size in every state, so the page never moves when the replay arrives
export function ViewerShell(props: ViewerShellProps) {
  const className = props.className ? `btv ${props.className}` : 'btv'
  // the bar and the page's content, measured together so a restyled bar or content that comes later still fits
  const [under, setUnder] = useState<HTMLDivElement | null>(null)
  const underHeightPx = useElementHeight(under)

  // fullscreen fits the stage to the screen's height, less what sits under it
  const rootStyle: ShellStyle = { ...props.style, '--btv-reserved': `${underHeightPx}px` }

  // fullscreen reads the shape back to fit the stage to the screen's height
  const stageStyle: CSSProperties & { '--btv-aspect': string } = {
    aspectRatio: String(props.aspectRatio),
    '--btv-aspect': String(props.aspectRatio),
  }

  return (
    <div ref={props.rootRef} className={className} style={rootStyle}>
      <style>{VIEWER_CSS}</style>
      <div ref={props.stageRef} className="btv-stage" style={stageStyle}>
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
