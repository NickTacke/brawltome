import type { ReactNode } from 'react'
import type { EmoteName } from './message-art'
import { EmotePicture, pictureRoom } from './message-art'

type PageMessageProps = {
  picture: EmoteName
  // for a page that shows several pictures in turn, so a change of picture moves no words
  tallestPicture?: EmoteName
  title: string
  detail: string
  isAnnounced?: boolean
  // what the visitor can do about it, under the message
  children?: ReactNode
}

// the top comes from the screen and the room of the picture, never from the words, so a line or a button that
// comes in later moves nothing above it. on a wide screen the middle of picture, words and search is at 46% of the
// space above the footer, where it looks centred: the exact middle looks low. the 10.5rem is what the room doesn't
// say: the frame's padding, the footer's share, and half of a heading, a line and the search. a phone stays near
// the top, where what the search finds still fits above the keyboard
const placeStyle = 'pt-[4.5vh] sm:pt-[max(0px,calc(46svh-10.5rem-var(--picture-room)*0.5rem))]'

// a page with only a picture and a message on it
export function PageMessage({
  picture,
  tallestPicture = picture,
  title,
  detail,
  isAnnounced = false,
  children,
}: PageMessageProps) {
  return (
    <div style={pictureRoom(tallestPicture)} className={`flex flex-col items-center gap-y-6 text-center ${placeStyle}`}>
      <div
        data-search-dim
        className="flex w-full flex-col items-center gap-y-6"
        aria-live={isAnnounced ? 'polite' : undefined}
      >
        <EmotePicture name={picture} />
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance text-strong sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-pretty text-soft sm:text-xl">{detail}</p>
        </div>
      </div>
      {children}
    </div>
  )
}
