// soon: the page isn't there yet. beta: it works, but isn't finished
export type PageStage = 'soon' | 'beta'

export const stageLabels = { soon: 'Soon', beta: 'Beta' } as const satisfies Record<PageStage, string>

// stands beside the title of an unfinished page, as a word that isn't filled in yet
export function BetaMark() {
  return (
    <span
      className="text-3xl font-bold text-ink sm:text-5xl"
      // painting the fill over the stroke hides the seams where parts of a letter overlap
      style={{ WebkitTextStroke: 'max(2px, 0.055em) var(--color-soft)', paintOrder: 'stroke fill' }}
    >
      {stageLabels.beta}
    </span>
  )
}
