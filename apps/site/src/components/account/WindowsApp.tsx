import { Link, useRouter } from '@tanstack/react-router'
import { signOutAccountPc } from '../../server/desktop-link'
import type { SignedInPcs } from './account-model'
import { buttonStyle, sectionTitleStyle } from './account-styles'
import { leaveAccount } from './leave-account'
import { PcList } from './PcList'

export function WindowsApp({ signedInPcs }: { signedInPcs: SignedInPcs }) {
  const router = useRouter()

  const ports = {
    signOut: (tokenId: string) => signOutAccountPc({ data: tokenId }),
    leave: () => leaveAccount(router),
  }

  return (
    <section>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className={sectionTitleStyle}>Windows app</h2>
        <Link to="/app" className={buttonStyle}>
          Download
        </Link>
      </div>
      {signedInPcs.status === 'loaded' ? (
        <PcList loadedPcs={signedInPcs.pcs} ports={ports} />
      ) : (
        <p className="mt-2 text-soft">Couldn't load your PCs</p>
      )}
    </section>
  )
}
