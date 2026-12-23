import type { RefreshStatus as Status } from './refresh-run'

export type RefreshStatusProps = { status: Status; onRetry: () => void }

type UpdatedTimeProps = RefreshStatusProps & { updatedText: string | null; hasTextBefore: boolean }

export function UpdatedTime({ status, onRetry, updatedText, hasTextBefore }: UpdatedTimeProps) {
  const separator = hasTextBefore ? ' · ' : ''
  const failedSeparator = updatedText ? ' · ' : ''

  // the live region is always there while the line is, so screen readers announce what appears in it. each text has an
  // element of its own, or react can't swap them on a page the browser translated
  return (
    <span aria-live="polite">
      {status === 'updating' && <span>{`${separator}Updating…`}</span>}
      {status !== 'updating' && updatedText && <span suppressHydrationWarning>{`${separator}${updatedText}`}</span>}
      {status === 'failed' && (
        <>
          <span>{`${hasTextBefore && !updatedText ? ' · ' : failedSeparator}Couldn't update · `}</span>
          <button type="button" onClick={onRetry} className="underline underline-offset-4 hover:text-strong">
            Try again
          </button>
        </>
      )}
    </span>
  )
}
