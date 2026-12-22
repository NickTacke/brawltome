import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import { lazy, Suspense, useRef } from 'react'
import { MatchIdentity } from './MatchIdentity'
import { columnPiece, mainColumn, modulesColumn, pageColumns, sideColumn } from './match-layout'
import { MatchModules } from './modules/MatchModules'
import { NeutralByStock } from './NeutralByStock'
import { ReliabilityNote } from './ReliabilityNote'
import { ReviewReplay } from './review/ReviewReplay'
import { SaveReplay } from './SaveReplay'
import { Scoreboard } from './Scoreboard'
import { backgroundUrlOf } from './stage/background-url'
import { useLegends } from './stage/use-legends'
import { useMatchArt } from './stage/use-match-art'
import { usePickedPlayer } from './use-picked-player'
import { useStickyTop } from './use-sticky-top'
import { WatchProvider } from './watch-moment'

// of this page only ?player=viewer plays in the replay viewer, so the rest doesn't wait for it
const ViewerReplay = lazy(() => import('./viewer/ViewerReplay').then((module) => ({ default: module.ViewerReplay })))

// past the content column on wide screens, as the replay wants the room; the rail is 3.5625rem
const widePage =
  'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2 ultrawide:w-[min(calc(100vw-3.5625rem-8rem),127.5rem)]'

// as tall as the replay with its tools, its bar and the lead beside or under it, so the page doesn't move when they come
function ViewerRoom() {
  return (
    <div className="@container">
      <div data-viewer-room className="pb-[14.4rem] @[40rem]:pb-[5.5rem]">
        <div className="aspect-video" />
      </div>
    </div>
  )
}

type MatchPageProps = { match: MatchDetailContract; insights: MatchInsights; isViewer?: boolean }

export function MatchPage({ match, insights, isViewer = false }: MatchPageProps) {
  const { players, picked, pick } = usePickedPlayer(insights)
  const art = useMatchArt(match.id, match.art)
  // the replay viewer loads its own art and timeline
  const legends = useLegends(art, isViewer ? null : match.playbackPath)
  const sideRef = useRef<HTMLElement>(null)
  const sideTopPx = useStickyTop(sideRef)

  if (!picked) {
    return null
  }

  const mapImage = isViewer
    ? { url: match.mapPictureUrl, isComing: false }
    : { url: backgroundUrlOf(legends.replay), isComing: legends.isDownloading }

  return (
    <WatchProvider>
      <div className={`pb-10 ${widePage} ${pageColumns}`}>
        <aside ref={sideRef} className={sideColumn} style={{ top: sideTopPx }}>
          <div data-column-piece="identity" className={`${columnPiece} max-xl:order-1 max-xl:pt-0`}>
            <MatchIdentity insights={insights} mapImage={mapImage} />
            <SaveReplay match={match} />
            <ReliabilityNote match={match} insights={insights} />
          </div>
          {/* on a phone the replay comes straight under the map's name, who played after it */}
          <div data-column-piece="players" className={`${columnPiece} max-xl:order-1 phone:order-3`}>
            <Scoreboard
              players={players}
              selectedSlot={picked.slot}
              stocks={insights.extras.stocks ?? 0}
              onSelect={pick}
            />
          </div>
          <div data-column-piece="neutral" className={`${columnPiece} max-xl:order-3`}>
            <NeutralByStock matchPlayer={picked} />
          </div>
        </aside>
        <div className={mainColumn}>
          <div data-column-piece="replay" className={`${columnPiece} max-xl:order-2`}>
            {isViewer ? (
              <Suspense fallback={<ViewerRoom />}>
                <ViewerReplay match={match} insights={insights} art={art} selectedSlot={picked.slot} />
              </Suspense>
            ) : (
              <ReviewReplay insights={insights} legends={legends} selectedSlot={picked.slot} />
            )}
          </div>
          <div data-column-piece="modules" className={`max-xl:order-4 ${modulesColumn}`}>
            <MatchModules insights={insights} players={players} picked={picked} onPick={pick} />
          </div>
        </div>
      </div>
    </WatchProvider>
  )
}
