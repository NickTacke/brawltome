import { inputName } from '@brawltome/game-player'

export function MoveChip({ move }: { move: string }) {
  return (
    <span className="flex h-6 items-center bg-white/[0.09] px-1.5 text-[0.8125rem] leading-none font-semibold text-strong">
      {inputName(move)}
    </span>
  )
}
