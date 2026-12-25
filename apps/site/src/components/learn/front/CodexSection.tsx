import { inputName } from '@brawltome/game-player'
import type { Codex } from '../codex/codex'
import type { CodexChoice, CodexSearch } from '../codex/codex-choice'
import { choiceOf, damageOptions, isWeaponPlayable, searchOf, shownEntries, startsOf } from '../codex/codex-choice'
import { weaponLine } from '../codex/codex-lines'
import { LabelledChoices } from '../LabelledChoices'
import { EntryTile } from './EntryTile'
import { WeaponRow } from './WeaponRow'

type CodexSectionProps = {
  gameUrl: string
  codex: Codex
  search: CodexSearch
  onFilter: (search: CodexSearch) => void
}

const anyStart = 'all'

function Filters({
  codex,
  choice,
  onChange,
}: {
  codex: Codex
  choice: CodexChoice
  onChange: (choice: CodexChoice) => void
}) {
  const starts = startsOf(codex, choice.weapon)

  const startOptions = [
    { value: anyStart, label: 'All' },
    ...starts.map(({ start, isThere }) => ({ value: start, label: inputName(start), isDisabled: !isThere })),
  ]

  return (
    <div className="flex flex-wrap items-center gap-x-10">
      {starts.some(({ isThere }) => isThere) && (
        <LabelledChoices
          label="Starts with"
          value={choice.starts ?? anyStart}
          options={startOptions}
          onChange={(start) => onChange({ ...choice, starts: start === anyStart ? null : start })}
        />
      )}
      {isWeaponPlayable(codex, choice.weapon) && (
        <LabelledChoices
          label="Their damage"
          value={choice.damage}
          options={damageOptions}
          onChange={(damage) => onChange({ ...choice, damage })}
        />
      )}
    </div>
  )
}

// every string the page knows of a weapon, as the match page shows what to fix: a still, what it cost, the moves
export function CodexSection({ gameUrl, codex, search, onFilter }: CodexSectionProps) {
  const choice = choiceOf(codex, search)
  const weapon = codex.weapons.find((one) => one.weapon === choice.weapon)
  const change = (next: CodexChoice) => onFilter(searchOf(next))

  return (
    <section id="combos" aria-labelledby="combos-title" className="mt-6 scroll-mt-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="combos-title" className="text-xl font-bold text-strong">
          Combos
        </h2>
        <p className="numeric text-sm text-soft">
          {`True held against 16 ways out in the game. The rest is counted in ${codex.matches} matches.`}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-10 gap-y-1">
        <WeaponRow
          codex={codex}
          weapon={choice.weapon}
          onPick={(picked) => change({ weapon: picked, starts: null, damage: 'any' })}
        />
        <Filters codex={codex} choice={choice} onChange={change} />
      </div>
      {weapon && (
        <p className="numeric mt-1.5 text-sm text-soft" role="status">
          <span className="font-semibold text-strong">{weapon.weapon}</span>
          {` · ${weaponLine(weapon, codex)}`}
          {isWeaponPlayable(codex, choice.weapon) && <span className="pointer-coarse:hidden">, yours to play</span>}
        </p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4 max-sm:gap-x-4">
        {shownEntries(codex, choice).map(({ entry, isDimmed }) => (
          <li key={entry.id} className="min-w-0">
            <EntryTile gameUrl={gameUrl} entry={entry} isDimmed={isDimmed} />
          </li>
        ))}
      </ul>
    </section>
  )
}
