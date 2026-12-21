import type { CSSProperties, ReactNode, Ref } from 'react'
import { VIEWER_CSS } from './styles'

type ViewerShellProps = {
  rootRef?: Ref<HTMLDivElement>
  stageRef?: Ref<HTMLDivElement>
  className: string | undefined
  style: CSSProperties | undefined
  aspectRatio: number
  stage: ReactNode
  bar: ReactNode
}

// the viewer's frame, the same size in every state, so the page never moves when the replay arrives
export function ViewerShell(props: ViewerShellProps) {
  const className = props.className ? `btv ${props.className}` : 'btv'

  // fullscreen reads the shape back to fit the stage to the screen's height
  const stageStyle: CSSProperties & { '--btv-aspect': string } = {
    aspectRatio: String(props.aspectRatio),
    '--btv-aspect': String(props.aspectRatio),
  }

  return (
    <div ref={props.rootRef} className={className} style={props.style}>
      <style>{VIEWER_CSS}</style>
      <div ref={props.stageRef} className="btv-stage" style={stageStyle}>
        {props.stage}
      </div>
      {props.bar}
    </div>
  )
}
