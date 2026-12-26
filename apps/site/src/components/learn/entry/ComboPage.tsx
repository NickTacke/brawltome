import { useState } from 'react'
import type { CodexEntry } from '../codex/codex'
import { entryName } from '../codex/codex'
import { landedLine, proofLine } from '../codex/codex-lines'
import { TrueBar } from '../codex/TrueBar'
import { startUrl } from '../game-files'
import { LabelledChoices } from '../LabelledChoices'
import { PicturePage } from '../PicturePage'
import type { SpeedChoice, UpChoice } from '../play-choices'
import { speedOptions, upOptions } from '../play-choices'
import { SitePlayer } from '../SitePlayer'
import { TenTries } from '../tries/TenTries'
import { pageTries, triesOf } from '../tries/tries'
import { useTries } from '../tries/use-tries'
import { EntryCrumb } from './EntryCrumb'

type ComboPageProps = { gameUrl: string; entry: CodexEntry; matches: number }

// a combo, played in the real game
export function ComboPage({ gameUrl, entry, matches }: ComboPageProps) {
  const [speed, setSpeed] = useState<SpeedChoice>('1')
  const [up, setUp] = useState<UpChoice>('neutral')
  const tries = useTries()

  const line = (
    <span className="flex items-center gap-3">
      {proofLine(entry)}
      <TrueBar trueAt={entry.trueAt} />
    </span>
  )

  return (
    <PicturePage crumb={<EntryCrumb entry={entry} />} title={entryName(entry)} line={line}>
      <SitePlayer
        gameUrl={gameUrl}
        combo={entry.id}
        poster={startUrl(gameUrl, entry.id)}
        speed={Number(speed)}
        isNeutralFirst={up === 'neutral'}
        onVerdict={({ kind }) => pageTries.add(entry.id, kind === 'landed')}
        aside={<TenTries tries={triesOf(tries, entry.id)} />}
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-10 gap-y-1 border-t border-line/60 pt-2 text-sm">
          <div className="flex flex-wrap gap-x-10 pointer-coarse:hidden">
            <LabelledChoices label="Speed" value={speed} options={speedOptions} onChange={setSpeed} />
            <LabelledChoices label="Holding up and a side" value={up} options={upOptions} onChange={setUp} />
          </div>
          <p className="numeric ml-auto flex min-h-9 items-center text-soft pointer-coarse:ml-0">
            {landedLine(entry, matches)}
          </p>
        </div>
      </SitePlayer>
    </PicturePage>
  )
}
