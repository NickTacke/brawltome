import { panelGround } from '../overview/panel-look'
import { StatSection } from '../stats/StatSection'
import { DodgeLayout } from './DodgeLayout'

// as many as most players have: all dodges, and the reasons they made them for
const usualRows = 7

// the section's empty panels, as large as they will be, so what stands under it stays where it is once the dodges come
export function DodgesComing() {
  return (
    <StatSection id="dodges" title="Dodges">
      <DodgeLayout
        list={Array.from({ length: usualRows }, (_, index) => (
          <div key={index} className={`min-h-0 rounded-lg max-xl:h-14 ${panelGround}`} />
        ))}
        screen={
          <div className={`rounded-xl p-2.5 ${panelGround}`}>
            <div className="max-xl:aspect-[16/10]" />
            <div className="max-xl:h-[6.75rem]" />
          </div>
        }
        graph={
          <div className={`rounded-xl p-3 ${panelGround}`}>
            <div className="max-xl:mt-6 max-xl:aspect-[470/428]" />
          </div>
        }
      />
    </StatSection>
  )
}
