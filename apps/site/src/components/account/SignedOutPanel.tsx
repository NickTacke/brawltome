import { LogoPanel } from '../logo/LogoPanel'
import { socialLinks } from '../social-links'

const discordIcon = socialLinks.find((link) => link.label === 'Discord')?.svg

type SignedOutPanelProps = { detail: string; signInUrl: string; errorMessage: string | null }

export function SignedOutPanel({ detail, signInUrl, errorMessage }: SignedOutPanelProps) {
  return (
    <LogoPanel title="Sign in to BrawlTome" detail={detail}>
      {/* sign-in runs on the api, which sets the session cookie and sends the browser back here */}
      <a
        href={signInUrl}
        className="mt-7 inline-flex h-11 items-center gap-2.5 rounded-control bg-[#5865F2] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#4f5bdc]"
      >
        {discordIcon}
        Continue with Discord
      </a>
      {errorMessage && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-400">
          {errorMessage}
        </p>
      )}
    </LogoPanel>
  )
}
