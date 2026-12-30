import { buttonStyle } from '../button-styles'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { LogoPanel } from '../logo/LogoPanel'
import type { LinkQuestion } from './desktop-link-model'

type LinkQuestionPanelProps = {
  question: LinkQuestion
  isSending: boolean
  hasFailed: boolean
  onApprove: () => void
  onCancel: () => void
}

export function LinkQuestionPanel({ question, isSending, hasFailed, onApprove, onCancel }: LinkQuestionPanelProps) {
  const { account, code, deviceName } = question

  return (
    <LogoPanel title="Sign in the Windows app?">
      <p className="mt-3 flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 text-soft">
        <img
          src={account.avatarUrl ?? legendAvatarUrl(null)}
          alt=""
          className="size-6 rounded-full bg-raised object-cover object-top"
        />
        <span className="font-semibold text-strong">{account.displayName}</span>
        <span>on</span>
        <span className="min-w-0 font-semibold wrap-anywhere text-strong">{deviceName}</span>
      </p>
      <p className="mt-7 font-mono text-4xl font-semibold tracking-wider text-strong">{code}</p>
      <p className="mt-3 max-w-xs text-sm text-pretty text-soft">
        Only approve if you just clicked Sign in in the app and it shows this code.
      </p>
      <div className="mt-7 flex gap-3">
        <button type="button" disabled={isSending} onClick={onCancel} className={buttonStyle}>
          Cancel
        </button>
        <button
          type="button"
          disabled={isSending}
          onClick={onApprove}
          className={`${buttonStyle} bg-raised hover:bg-line!`}
        >
          Approve
        </button>
      </div>
      {hasFailed && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-400">
          Something went wrong. Try again.
        </p>
      )}
    </LogoPanel>
  )
}
