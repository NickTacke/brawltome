import { createFileRoute } from '@tanstack/react-router'
import { DesktopLink } from '../components/desktop-link/DesktopLink'
import { LoadError } from '../components/page-message/LoadError'
import { getDesktopLink } from '../server/desktop-link'

const codePattern = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i

// where the windows app sends the browser to sign it in
export const Route = createFileRoute('/desktop/link')({
  validateSearch: (search: Record<string, unknown>): { code?: string } => ({
    // a code of only digits arrives as a number
    code: codePattern.test(String(search.code)) ? String(search.code) : undefined,
  }),
  loaderDeps: ({ search }) => ({ code: search.code ?? null }),
  loader: ({ deps }) => getDesktopLink({ data: deps.code }),
  head: () => ({ meta: [{ title: 'Sign in the Windows app | BrawlTome' }, { name: 'robots', content: 'noindex' }] }),
  // about one visitor's account, so no cache between the browser and the site may keep the page. and no page may put it
  // in a frame, where a click meant for something else could approve
  headers: () => ({ 'cache-control': 'private, no-store', 'content-security-policy': "frame-ancestors 'none'" }),
  errorComponent: () => <LoadError title="This sign-in couldn't be loaded" />,
  component: DesktopLinkRoute,
})

function DesktopLinkRoute() {
  return <DesktopLink page={Route.useLoaderData()} />
}
