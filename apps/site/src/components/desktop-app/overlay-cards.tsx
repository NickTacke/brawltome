import { formatGrouped, winPercent, winRateColour } from '../player/player-format'
import {
  Card,
  Change,
  Dot,
  Elo,
  Figures,
  Name,
  Outcome,
  Peak,
  Portrait,
  Spinner,
  Stat,
  Sub,
  u,
  Waiting,
} from './card-parts'
import type { NightMatch, Opponent, Teammate } from './night'

// the app's cards as apps/desktop/ui/overlay draws them, filled from a match of the night

type LoadingCardProps = { match: NightMatch; isKnown: boolean }

function WinRate({ wins, games }: { wins: number; games: number }) {
  const percent = Math.round(winPercent(wins, games))

  return (
    <Stat isSecond label={`${formatGrouped(games)} games`}>
      <span className={winRateColour(percent)} style={{ fontSize: u(20) }}>
        {percent}%
      </span>
    </Stat>
  )
}

// the game says a 1v1 opponent's Elo and games at once. the peak and the win rate are looked up
export function SoloCard({ match: { key, tier, opponents, standing }, isKnown }: LoadingCardProps) {
  const [opponent] = opponents

  return (
    <Card tier={tier} bannerKey={key}>
      <span className="flex items-center" style={{ gap: u(12), padding: `${u(11)} ${u(14)} ${u(10)}` }}>
        <Portrait legend={opponent?.legend ?? null} size="large" />
        <span className="min-w-0 flex-1">
          <Name>{opponent?.name}</Name>
          <Sub>{tier}</Sub>
        </span>
      </span>
      <Figures>
        <Stat label="Elo / peak">
          <Elo>{standing.rating}</Elo>
          {isKnown ? (
            <Peak rating={standing.peakRating} />
          ) : (
            <Waiting width={48} height={16} className="ml-[calc(6*var(--u))] self-center" />
          )}
        </Stat>
        {isKnown ? (
          <WinRate wins={standing.wins} games={standing.games} />
        ) : (
          <Stat isSecond label={`${formatGrouped(standing.games)} games`}>
            <Waiting width={54} height={22} className="self-center" />
          </Stat>
        )}
      </Figures>
    </Card>
  )
}

function TeamPlayer({ opponent, tier }: { opponent: Opponent; tier: string }) {
  return (
    <span className="flex items-center" style={{ gap: u(12), padding: `${u(2)} ${u(14)}` }}>
      <Portrait legend={opponent.legend} size="small" />
      <span className="min-w-0 flex-1">
        <Name>{opponent.name}</Name>
        <Sub>
          {opponent.ownRating === null ? null : (
            <>
              {tier}
              <Dot />
              <b>{opponent.ownRating}</b>
            </>
          )}
        </Sub>
      </span>
    </span>
  )
}

// the game says each player's own 2v2 Elo. the team's is looked up, so the banner waits for it
export function TeamCard({ match: { key, tier, opponents, standing }, isKnown }: LoadingCardProps) {
  return (
    <Card tier={isKnown ? tier : null} bannerKey={key}>
      <span className="flex flex-col" style={{ gap: u(4), paddingBlock: u(9) }}>
        {opponents.map((opponent) => (
          <TeamPlayer key={opponent.name} opponent={opponent} tier={tier} />
        ))}
      </span>
      <Figures>
        {isKnown ? (
          <>
            <Stat label="Team Elo / peak">
              <Elo>{standing.rating}</Elo>
              <Peak rating={standing.peakRating} />
            </Stat>
            <WinRate wins={standing.wins} games={standing.games} />
          </>
        ) : (
          <>
            <span className="flex flex-col" style={{ gap: u(4) }}>
              <Waiting width={150} height={30} />
              <Waiting width={64} height={12} />
            </span>
            <Spinner />
          </>
        )}
      </Figures>
    </Card>
  )
}

// whoever the game puts beside a player who queued alone, from the game's memory
export function TeammateCard({ teammate, tier }: { teammate: Teammate; tier: string }) {
  return (
    <Card tier={tier} bannerKey={teammate.name}>
      <span className="flex items-center" style={{ gap: u(12), padding: `${u(11)} ${u(14)} ${u(10)}` }}>
        <Portrait legend={teammate.legend} size="large" />
        <span className="min-w-0 flex-1">
          <Name>{teammate.name}</Name>
          <Sub>
            <span className="text-win">Your teammate</span>
            <Dot />
            {tier}
          </Sub>
        </span>
      </span>
      <Figures>
        <Stat label="Their 2v2 Elo">
          <Elo>{teammate.rating}</Elo>
        </Stat>
        <Stat isSecond label="games">
          <span style={{ fontSize: u(20) }}>{formatGrouped(teammate.games)}</span>
        </Stat>
      </Figures>
    </Card>
  )
}

function OpponentPortraits({ opponents }: { opponents: Opponent[] }) {
  const [first, second] = opponents

  if (second === undefined) {
    return <Portrait legend={first?.legend ?? null} size="small" />
  }

  return (
    <span className="relative shrink-0" style={{ width: u(44), height: u(40) }}>
      <Portrait legend={first?.legend ?? null} size="pair" className="absolute top-0 left-0" />
      <Portrait legend={second.legend} size="pair" className="absolute right-0 bottom-0" />
    </span>
  )
}

function Own2v2Row({ before, after }: { before: number; after: number }) {
  return (
    <span
      className="flex items-center justify-between border-t border-line/60 font-bold whitespace-nowrap text-soft"
      style={{ minHeight: u(32), padding: `${u(6)} ${u(14)}`, fontSize: u(13) }}
    >
      Your 2v2 Elo
      <span className="font-extrabold text-text tabular-nums" style={{ fontSize: u(15) }}>
        {before} → {after}
        <Change change={after - before} size={14} />
      </span>
    </span>
  )
}

// the card on the results screen: the banner is the player's own rank after the match
export function ResultCard({ match }: { match: NightMatch }) {
  const names = match.opponents.map(({ name }) => name).join(' + ')

  return (
    <Card tier={match.tier} bannerKey={`${match.key}-result`}>
      <span className="flex items-center" style={{ gap: u(10), padding: `${u(8)} ${u(14)}` }}>
        <OpponentPortraits opponents={match.opponents} />
        <Outcome isWin={match.isWin} />
        <span className="flex min-w-0 font-semibold whitespace-nowrap text-soft" style={{ gap: u(4), fontSize: u(13) }}>
          vs <b className="min-w-0 truncate font-bold text-strong">{names}</b>
        </span>
      </span>
      <Figures isResult>
        <Stat label={match.mode === '1v1' ? 'Elo' : 'Team Elo'}>
          <span className="font-bold text-soft" style={{ marginRight: u(6), fontSize: u(17) }}>
            {match.eloBefore} →
          </span>
          <Elo>{match.eloAfter}</Elo>
          <Change change={match.eloAfter - match.eloBefore} size={17} />
        </Stat>
      </Figures>
      {match.own2v2 ? <Own2v2Row {...match.own2v2} /> : null}
    </Card>
  )
}
