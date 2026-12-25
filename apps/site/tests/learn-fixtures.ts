import type { Codex, CodexEntry } from '../src/components/learn/codex/codex'

const counted = { damage: 20, landed: 0, noTime: 0, players: 0, trueAt: [] }

const played = (entry: Partial<CodexEntry> & Pick<CodexEntry, 'id' | 'weapon' | 'inputs'>): CodexEntry => ({
  ...counted,
  isPlayable: true,
  ...entry,
})

export const codex: Codex = {
  matches: 145,
  weapons: [
    { weapon: 'Gauntlets', matches: 90, followUps: 800, noTime: 20 },
    { weapon: 'Greatsword', matches: 19, followUps: 73, noTime: 20 },
    { weapon: 'Hammer', matches: 40, followUps: 300, noTime: 90 },
    { weapon: 'Sword', matches: 80, followUps: 900, noTime: 300 },
  ],
  entries: [
    played({ id: 'hammer-short', weapon: 'Hammer', inputs: ['dlight', 'slight'], trueAt: [0, 60], landed: 3 }),
    played({ id: 'hammer-long', weapon: 'Hammer', inputs: ['dlight', 'jump', 'sair'], trueAt: [0, 50, 100, 150] }),
    {
      ...counted,
      id: 'sword-slight-nlight',
      weapon: 'Sword',
      inputs: ['slight', 'nlight'],
      isPlayable: false,
      landed: 32,
    },
    played({ id: 'sword-rare', weapon: 'Sword', inputs: ['dlight', 'rec'], trueAt: [0, 150], landed: 2, noTime: 2 }),
    played({
      id: 'sword-often',
      weapon: 'Sword',
      inputs: ['dlight', 'jump', 'dair'],
      trueAt: [0, 150],
      landed: 14,
      noTime: 13,
      players: 10,
    }),
    {
      ...counted,
      id: 'gauntlets-slight-rec',
      weapon: 'Gauntlets',
      inputs: ['slight', 'rec'],
      isPlayable: false,
      landed: 55,
      players: 29,
    },
  ],
}
