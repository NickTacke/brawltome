import { useRouterState } from '@tanstack/react-router'
import { raisedButtonStyle } from '../button-styles'
import { EmotePicture } from './message-art'
import { PageMessage } from './PageMessage'
import { reloadAddress } from './reload-address'

const detail = "Something went wrong on our side. It's usually back in a moment."

// a fixed message, the error itself is for the server log. the link loads the page again, and only when the visitor
// asks: retries on a timer would come from everyone at once, at an api that is already struggling
export function LoadError({ title }: { title: string }) {
  const retryHref = useRouterState({
    select: ({ location }) => reloadAddress(location.pathname, location.searchStr),
  })

  return (
    <PageMessage art={<EmotePicture name="rip" />} title={title} detail={detail}>
      <a href={retryHref} className={`mt-7 ${raisedButtonStyle}`}>
        Try again
      </a>
    </PageMessage>
  )
}

// for a route that names no page of its own
export function PageLoadError() {
  return <LoadError title="This page couldn't be loaded" />
}
