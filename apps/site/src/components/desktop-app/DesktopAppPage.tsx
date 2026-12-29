import type { ReactNode } from 'react'
import { discordInviteUrl } from '../social-links'
import { installerUrl } from './download'

type Moment = { title: string; line: string; picture: string; alt: string }

const matchLoads: Moment = {
  title: 'When the match loads',
  line: "Your opponent's Elo, peak and win rate, before the first hit.",
  picture: '/images/app/1v1.webp',
  alt: "A card over the game with the opponent's name, legend, Elo, peak and win rate",
}

const inTeams: Moment = {
  title: 'In 2v2',
  line: "Their team's Elo and both players on it. Queued alone? You see your teammate too.",
  picture: '/images/app/2v2.webp',
  alt: "A card over the game with both opponents and their team's Elo",
}

const afterMatch: Moment = {
  title: 'After the match',
  line: 'What it did to your Elo.',
  picture: '/images/app/result.webp',
  alt: 'A card over the game that says won, with the Elo before and after',
}

// narrow pictures keep the right side of the screen, where the card is
function MomentPicture({ title, line, picture, alt, isWide = false }: Moment & { isWide?: boolean }) {
  const shape = isWide ? 'aspect-square md:aspect-[94/37]' : 'aspect-square md:aspect-[3/2]'

  return (
    <section>
      <img
        src={picture}
        alt={alt}
        width={1880}
        height={740}
        className={`w-full rounded-control object-cover object-right ${shape}`}
      />
      <h2 className="mt-4 text-xl font-bold text-strong">{title}</h2>
      <p className="mt-1 leading-relaxed text-text">{line}</p>
    </section>
  )
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <h3 className="font-semibold text-strong">{title}</h3>
      <p className="mt-1 leading-relaxed text-text">{children}</p>
    </li>
  )
}

function InstallSteps() {
  return (
    <section className="border-t border-line/50 py-8">
      <h2 className="text-xl font-bold text-strong">Installing it</h2>
      <ol className="mt-4 grid gap-x-12 gap-y-6 md:grid-cols-3">
        <Step title="Keep the download">Your browser may say the file isn't commonly downloaded. Choose Keep.</Step>
        <Step title="Run anyway">
          Windows says it protected your PC, because the app isn't signed yet. Click More info, then Run anyway.
        </Step>
        <Step title="Start Brawlhalla">
          A small card says the app is ready. After that it starts with Windows and updates itself while the game is
          closed.
        </Step>
      </ol>
      <p className="mt-6 text-sm leading-relaxed text-soft">
        With Smart App Control on, Windows 11 blocks the app and gives no way to allow it. Stuck on something else? Ask
        on{' '}
        <a href={discordInviteUrl} className="text-primary underline underline-offset-4">
          our Discord
        </a>
        .
      </p>
    </section>
  )
}

export function DesktopAppPage() {
  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 border-b border-line/50 pb-8">
        <div>
          <h1 className="pr-11 text-4xl font-bold tracking-tight text-strong md:pr-0">BrawlTome for Windows</h1>
          <p className="mt-3 text-lg text-text">See who you're up against in ranked, right in the game.</p>
        </div>
        <div className="flex items-center gap-4">
          <p className="text-sm text-soft">Windows 10 and 11</p>
          <a
            href={installerUrl}
            className="inline-flex h-11 items-center rounded-control bg-primary px-5 font-semibold text-primary-ink transition-opacity hover:opacity-90"
          >
            Download
          </a>
        </div>
      </header>
      <div className="grid gap-x-8 gap-y-10 py-8 md:grid-cols-2">
        <div className="md:col-span-2">
          <MomentPicture {...matchLoads} isWide />
        </div>
        <MomentPicture {...inTeams} />
        <MomentPicture {...afterMatch} />
      </div>
      <InstallSteps />
    </div>
  )
}
