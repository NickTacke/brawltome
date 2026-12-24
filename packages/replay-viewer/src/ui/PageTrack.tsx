import type { ReactElement } from 'react'

// the viewer's own seek line, none, or the page's in its place
export type SeekTrack = boolean | ReactElement

// the page's own seek line, or the room where one would be
export function PageTrack({ track }: { track: false | ReactElement }) {
  return track === false ? <span className="btv-track-room" /> : <div className="btv-seek btv-seek-page">{track}</div>
}
