import { createFileRoute } from '@tanstack/react-router'
import type { AccountError } from '../components/account/account-errors'
import { accountErrorMessage, parseAccountError } from '../components/account/account-errors'
import { SignedInPage } from '../components/account/SignedInPage'
import { SignedOutPanel } from '../components/account/SignedOutPanel'
import { LoadError } from '../components/page-message/LoadError'
import { getAccount } from '../server/account'

export const Route = createFileRoute('/account')({
  // the api sends a failed sign-in or steam check back here with ?error=<code>
  validateSearch: (search: Record<string, unknown>): { error?: AccountError } => ({
    error: parseAccountError(search.error),
  }),
  loader: () => getAccount(),
  head: () => ({ meta: [{ title: 'Account | BrawlTome' }, { name: 'robots', content: 'noindex' }] }),
  // one visitor's account, so no cache between the browser and the site may keep the page
  headers: () => ({ 'cache-control': 'private, no-store' }),
  errorComponent: AccountLoadError,
  component: AccountRoute,
})

function AccountLoadError() {
  return <LoadError title="Your account couldn't be loaded" />
}

function AccountRoute() {
  const page = Route.useLoaderData()
  const { error } = Route.useSearch()
  const errorMessage = accountErrorMessage(error)

  if (page.kind === 'signedOut') {
    return (
      <SignedOutPanel
        detail="Pin the players you follow, link your own Brawlhalla account and get an API key."
        signInUrl={page.signInUrl}
        errorMessage={errorMessage}
      />
    )
  }

  return <SignedInPage page={page} errorMessage={errorMessage} />
}
