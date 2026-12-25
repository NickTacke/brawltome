import type { ReactElement } from 'react'
import { pageKeyHandlers } from '../hooks/page-keys'

// the viewer's own seek line, none, or the page's in its place
export type SeekTrack = boolean | ReactElement

// the page's own seek line before the match can play, or the room where one would be
export function PageTrack({ track }: { track: false | ReactElement }) {
  if (track === false) {
    return <span className="btv-track-room" />
  }

  return (
    <div className="btv-seek btv-seek-page" {...pageKeyHandlers}>
      {track}
    </div>
  )
}
