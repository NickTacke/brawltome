import { AppStage } from './AppStage'
import { DownloadRow } from './DownloadRow'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

// a darker ground from edge to edge of the window, as a desk under the game and the app. the shadow paints past
// the page's column without making it any wider
const desk =
  'bg-(--ground) py-6 shadow-[0_0_0_100vmax_var(--ground)] [--ground:color-mix(in_oklab,var(--color-ink)_86%,black)] [clip-path:inset(0_-100vmax)]'

// the note after the click is taller than the button, so its room is kept and nothing under it moves. under the
// headline the button comes first, at the line's end last, so it stays where it was clicked
const downloadRoom = 'flex min-w-0 items-center md:min-h-[3.75rem]'

// the page is the app at work
export function DesktopAppPage() {
  return (
    <div className={widePage}>
      <header className="mb-6 flex items-center justify-between gap-x-8 gap-y-4 max-xl:flex-col max-xl:items-start">
        <h1 className="text-3xl font-bold tracking-tight text-strong max-md:pr-11 sm:text-5xl">Windows app</h1>
        <div className={`${downloadRoom} xl:hidden`}>
          <DownloadRow isStart />
        </div>
        <div className={`${downloadRoom} max-xl:hidden`}>
          <DownloadRow />
        </div>
      </header>
      <div className={desk}>
        <AppStage />
      </div>
    </div>
  )
}
