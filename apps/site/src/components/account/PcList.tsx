import type { SignedInPcContract } from '@brawltome/contracts'
import { timeAgo } from '../../lib'
import { listRowStyle, listStyle, rowButtonStyle } from './account-styles'
import type { SignedInPcsPorts } from './use-signed-in-pcs'
import { useSignedInPcs } from './use-signed-in-pcs'

// the pcs the windows app is signed in on
export function PcList({ loadedPcs, ports }: { loadedPcs: SignedInPcContract[]; ports: SignedInPcsPorts }) {
  const { pcs, failedId, signOutPc } = useSignedInPcs(loadedPcs, ports)

  if (pcs.length === 0) {
    return null
  }

  return (
    <ul className={`mt-3 ${listStyle}`}>
      {pcs.map(({ tokenId, deviceName, lastUsedAt }) => (
        <li key={tokenId} className={`flex items-center gap-4 ${listRowStyle}`}>
          <span className="min-w-0 flex-1 truncate font-semibold text-strong">{deviceName}</span>
          <span suppressHydrationWarning className="text-sm whitespace-nowrap text-soft">
            Used {timeAgo(lastUsedAt)}
          </span>
          <button
            type="button"
            aria-label={failedId === tokenId ? `Try again to sign out ${deviceName}` : `Sign out ${deviceName}`}
            onClick={() => void signOutPc(tokenId)}
            className={rowButtonStyle}
          >
            <span aria-live="polite">{failedId === tokenId ? 'Try again' : 'Sign out'}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
