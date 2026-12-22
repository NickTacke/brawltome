import { formatDamage } from '../../match-format'
import type { MatchStory, StoryMoment } from '../match-story'
import type { Caption } from './finding'
import { leadDetail, leadWords } from './lead-words'

// the damage the enemy was on before the first hit
function enemyDamage({ openings }: MatchStory, moment: StoryMoment): string {
  const opening = openings.find(({ index }) => `punish-${index}` === moment.key)

  return opening ? `at ${formatDamage(opening.damageFrom)}` : ''
}

// what led to one of a finding's times, in a few words
export function captionOf(caption: Caption, story: MatchStory, moment: StoryMoment): string {
  switch (caption) {
    case 'own':
      return leadWords(moment.lead, 'own')
    case 'theirs':
      return leadWords(moment.lead, 'theirs')
    case 'enemy-damage':
      return enemyDamage(story, moment) && `Enemy ${enemyDamage(story, moment)}`
    case 'ko-damage':
      return moment.ko ? `KO at ${formatDamage(moment.ko.damage)}` : ''
  }
}

// the same in a word or two, and nothing when it would only repeat the finding
export function detailOf(caption: Caption, story: MatchStory, moment: StoryMoment): string {
  switch (caption) {
    case 'own':
    case 'theirs':
      return leadDetail(moment.lead)
    case 'enemy-damage':
      return enemyDamage(story, moment)
    case 'ko-damage':
      return moment.ko ? `at ${formatDamage(moment.ko.damage)}` : ''
  }
}
