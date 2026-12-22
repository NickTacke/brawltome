import { walkMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { pageSides } from '../stats/page-sides'
import type { FindingGroup } from './FindingBoard'
import { FindingHead, GroupTitle } from './FindingHead'
import type { Finding } from './finding'
import { MomentThumb } from './MomentThumb'
import { captionOf, detailOf } from './moment-caption'
import { useMomentClips } from './use-moment-clips'

type StripProps = { finding: Finding; slot: number; story: MatchStory; replay: MatchReplay | null }

// one finding laid open: what it is, and under it every time it happened as a picture
function FindingStrip({ finding, slot, story, replay }: StripProps) {
  const { shown, clips } = useMomentClips(story, finding.moments)

  return (
    <div
      role="toolbar"
      tabIndex={-1}
      aria-label={finding.title}
      onKeyDown={walkMarks}
      className="border-t border-line/40 py-5 outline-none first:border-t-0 first:pt-0 last:pb-0"
    >
      <FindingHead finding={finding} slot={slot} clips={clips} />
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-3 gap-y-4 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:scroll-px-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1">
        {shown.map(({ moment }, index) => (
          <MomentThumb
            key={moment.key}
            moment={moment}
            clips={clips}
            index={index}
            caption={captionOf(finding.caption, story, moment)}
            detail={detailOf(finding.caption, story, moment)}
            replay={replay}
          />
        ))}
      </div>
    </div>
  )
}

type FindingStripsProps = { groups: FindingGroup[]; slot: number; story: MatchStory; replay: MatchReplay | null }

// what to fix beside what worked, every finding open at once with the heaviest first, so nothing has to be opened to
// see a time it happened
export function FindingStrips({ groups, slot, story, replay }: FindingStripsProps) {
  return (
    <div className={`grid items-start gap-x-16 gap-y-10 pt-8 pb-9 max-lg:pt-6 max-lg:pb-7 xl:grid-cols-2 ${pageSides}`}>
      {groups.map(({ id, title, summary, findings, empty }) => (
        <section key={id} aria-labelledby={id} data-title={title} className="min-w-0">
          <GroupTitle id={id} title={title} summary={summary} />
          {findings.length === 0 ? <p className="text-soft">{empty}</p> : null}
          {findings.map((finding) => (
            <FindingStrip key={finding.key} finding={finding} slot={slot} story={story} replay={replay} />
          ))}
        </section>
      ))}
    </div>
  )
}
