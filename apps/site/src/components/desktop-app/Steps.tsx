import { sceneMs } from './use-scenes'

type StepItem = { mode: string; moment: 'loads' | 'ends' }

type StepsProps = { steps: StepItem[]; step: number; isPlaying: boolean; onPick: (step: number) => void }

// the line of a step fills while its scene plays, and stays full once the visitor has picked one
function StepLine({ isPlaying }: { isPlaying: boolean }) {
  return (
    <span
      className={`block h-full origin-left bg-strong ${isPlaying ? 'transition-transform ease-linear motion-reduce:transition-none starting:scale-x-0' : ''}`}
      style={{ transitionDuration: `${sceneMs}ms` }}
    />
  )
}

// the scenes under the game's screen, like a film's chapters. a mode stands once, under the first scene of its match
export function Steps({ steps, step, isPlaying, onPick }: StepsProps) {
  const shownMode = steps[step]?.mode

  return (
    <div className="flex min-w-0 flex-1 gap-1.5 max-sm:basis-full">
      {steps.map(({ mode, moment }, index) => (
        <button
          key={`${mode} ${moment}`}
          type="button"
          aria-label={`${mode} ${moment}`}
          aria-pressed={index === step}
          onClick={() => onPick(index)}
          className={`group flex-1 cursor-pointer text-left text-sm font-semibold whitespace-nowrap transition-colors max-sm:text-xs ${mode === shownMode ? 'text-strong' : 'text-soft hover:text-text'}`}
        >
          <span className="mb-2.5 block h-0.5 overflow-hidden bg-line group-hover:bg-soft/50">
            {index === step ? <StepLine isPlaying={isPlaying} /> : null}
          </span>
          <span className="block h-5">{moment === 'loads' ? mode : null}</span>
        </button>
      ))}
    </div>
  )
}
