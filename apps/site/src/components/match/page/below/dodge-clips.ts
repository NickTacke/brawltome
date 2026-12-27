import type { Clip } from '../clips/clip'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { saidHitsOf } from '../match-story'
import type { Punish } from './dodge-rows'
import type { Dodge } from './dodges'

// enough after a dodge to see what came of it. what led to it is the run-up a film and the replay have anyway
const afterMs = 900
// what came of a dodge began within this of it, and a film of it is no longer than this
const answerMs = 1600
const longestMs = 2200

// a hit is the punish when it landed after the dodge, give or take how the story rounds its times
const roundedMs = 40

// the string a dodge led to: the one that punished it, which may have begun before it, or their own after one made
// to hit
function stringAfter(story: MatchStory, { slot, timeMs, end, hitBy }: Dodge): StoryMoment | null {
  if (end === 'nothing' || end === 'lost') {
    return null
  }

  const isAfter = ({ startMs }: StoryMoment) => startMs >= timeMs && startMs <= timeMs + answerMs
  const isAround = ({ startMs, endMs }: StoryMoment) => startMs <= timeMs + answerMs && endMs >= timeMs

  if (end === 'hit') {
    return story.moments.find((own) => own.victim === slot && own.attacker === hitBy && isAround(own)) ?? null
  }

  return story.moments.find((moment) => isAfter(moment) && moment.attacker === slot) ?? null
}

// the hits of the string that landed after the dodge, timed from it
function hitsIn(after: StoryMoment | null, dodgeMs: number): StoryHit[] {
  if (!after) {
    return []
  }

  const timed = saidHitsOf(after).map((hit) => ({ ...hit, offsetMs: hit.offsetMs + after.startMs - dodgeMs }))

  return timed.filter(({ offsetMs }) => offsetMs >= -roundedMs)
}

function clipOf(story: MatchStory, dodge: Dodge): Clip {
  const { key, slot, timeMs, enemy } = dodge
  const after = stringAfter(story, dodge)
  const hits = hitsIn(after, timeMs)

  return {
    key,
    startMs: timeMs,
    endMs: Math.min(Math.max(timeMs + afterMs, after?.endMs ?? 0), timeMs + longestMs),
    slots: enemy === null ? [slot] : [slot, enemy],
    attacker: after?.attacker ?? null,
    hits,
    // of a string that began before the dodge only what it cost from there
    damage: hits.reduce((sum, { damage }) => sum + damage, 0),
    ko: null,
    haltMs: timeMs,
  }
}

export type DodgeClips = {
  clipOf: (dodge: Dodge) => Clip
  // the first move of what punished a dodge
  punishOf: (dodge: Dodge) => Punish | null
}

function punishIn(dodge: Dodge, { hits, attacker }: Clip): Punish | null {
  const [first] = hits

  if (dodge.end !== 'hit' || !first || attacker === null) {
    return null
  }

  return { code: first.code, weapon: first.weapon, attacker }
}

// one clip for every dodge, the same one each time, so a set can find it again
export function readDodgeClips(story: MatchStory, dodges: Dodge[]): DodgeClips {
  const clips = new Map(dodges.map((dodge) => [dodge.key, clipOf(story, dodge)]))

  return {
    clipOf: (dodge) => clips.get(dodge.key) ?? clipOf(story, dodge),
    punishOf: (dodge) => punishIn(dodge, clips.get(dodge.key) ?? clipOf(story, dodge)),
  }
}
