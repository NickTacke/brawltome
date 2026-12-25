import { raisedButtonStyle } from '../button-styles'
import { PageMessage } from './PageMessage'

const detail = "Something went wrong on our side. It's usually back in a moment."

// a fixed message, the error itself is for the server log
export function LoadError({ title, retryHref }: { title: string; retryHref: string }) {
  return (
    <PageMessage title={title} detail={detail}>
      <a href={retryHref} className={`mt-7 ${raisedButtonStyle}`}>
        Try again
      </a>
    </PageMessage>
  )
}
