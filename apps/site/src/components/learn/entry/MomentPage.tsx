import { useEffect, useRef, useState } from 'react'
import { siteOrigin } from '../../../site-origin'
import { momentAddress } from '../../match/link/moment-address'
import type { CodexEntry } from '../codex/codex'
import { canBeDodged, entryName, pairOf } from '../codex/codex'
import { countedLine, proofLine } from '../codex/codex-lines'
import { startUrl } from '../game-files'
import { LabelledChoices } from '../LabelledChoices'
import { PicturePage } from '../PicturePage'
import type { SpeedChoice } from '../play-choices'
import { speedOptions } from '../play-choices'
import { EntryCrumb } from './EntryCrumb'
import type { Moment } from './moment'
import { loadMoment } from './moment'
import { playMoment } from './play-moment'
import { StunBar } from './StunBar'

type MomentPageProps = { gameUrl: string; entry: CodexEntry; matches: number }

const playable = new Set(['Sword', 'Hammer'])

function useMoment(gameUrl: string, id: string, speed: SpeedChoice) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const markerRef = useRef<HTMLSpanElement>(null)
  const speedRef = useRef(speed)
  const [moment, setMoment] = useState<Moment | null>(null)

  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  useEffect(() => {
    const leaving = new AbortController()
    const { signal } = leaving

    const mark = ([first, second]: Moment['hits'], step: number) => {
      const share = (step - first) / (second - first)

      if (markerRef.current) {
        markerRef.current.style.left = `${share * 100}%`
        markerRef.current.style.opacity = share >= 0 && share <= 1 ? '1' : '0'
      }
    }

    const play = async () => {
      const loaded = await loadMoment(gameUrl, id, signal)

      setMoment(loaded)

      if (canvasRef.current) {
        await playMoment(canvasRef.current, {
          gameUrl,
          moment: loaded,
          signal,
          speed: () => Number(speedRef.current),
          onStep: (step) => mark(loaded.hits, step),
          onError: reportError,
        })
      }
    }

    // the still stays, with the numbers under it
    play().catch((error: unknown) => {
      if (!signal.aborted) {
        reportError(error)
      }
    })

    return () => leaving.abort()
  }, [gameUrl, id])

  return { canvasRef, markerRef, moment }
}

// a string of a weapon the page can't play, as somebody landed it in a match
export function MomentPage({ gameUrl, entry, matches }: MomentPageProps) {
  const [speed, setSpeed] = useState<SpeedChoice>('1')
  const { canvasRef, markerRef, moment } = useMoment(gameUrl, entry.id, speed)
  const line = <span className={canBeDodged(entry) ? 'text-record-loss' : ''}>{proofLine(entry)}</span>

  return (
    <PicturePage crumb={<EntryCrumb entry={entry} />} title={entryName(entry)} line={line}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${entry.weapon} ${entryName(entry)} in a match`}
        className="block aspect-video w-full rounded-control bg-raised bg-cover"
        style={{ backgroundImage: `url(${startUrl(gameUrl, entry.id)})` }}
      />
      <div className="mt-3 min-h-11">
        {moment && <StunBar moves={pairOf(entry)} stun={moment.stun} markerRef={markerRef} />}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-10 gap-y-1 border-t border-line/60 pt-2 text-sm">
        <p className="numeric flex min-h-9 items-center text-text">{countedLine(entry, matches)}</p>
        <LabelledChoices label="Speed" value={speed} options={speedOptions} onChange={setSpeed} />
        {moment && (
          <a
            href={momentAddress(siteOrigin, moment.match, moment.atMs)}
            className="ml-auto flex h-9 items-center font-semibold text-strong hover:underline"
          >
            Open the match
          </a>
        )}
      </div>
      {!playable.has(entry.weapon) && (
        <p className="text-sm text-soft pointer-coarse:hidden">{`You can't play ${entry.weapon} here yet. Sword and Hammer you can.`}</p>
      )}
    </PicturePage>
  )
}
