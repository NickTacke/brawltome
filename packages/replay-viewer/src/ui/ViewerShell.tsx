import type { CSSProperties, ReactNode, Ref } from 'react'
import { useRef } from 'react'
import { useElementHeight } from '../hooks/use-element-height'
import { VIEWER_CSS } from './styles'

// the control bar's height, which the stage leaves room for in fullscreen
const barHeightPx = 48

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
  const pageRef = useRef<HTMLDivElement>(null)
  const pageHeightPx = useElementHeight(pageRef)

  // fullscreen fits the stage to the screen's height, less what sits under it
  const reservedPx = (props.bar ? barHeightPx : 0) + (props.children ? pageHeightPx : 0)
  const rootStyle: ShellStyle = { ...props.style, '--btv-reserved': `${reservedPx}px` }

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
      {props.bar}
      {props.children ? (
        <div ref={pageRef} className="btv-page">
          {props.children}
        </div>
      ) : null}
    </div>
  )
}
