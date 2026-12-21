import type { ReplayPlayerInput, ReplayTimelineInput } from '@brawltome/replay-viewer'

// the match the viewer's demo and the stills show, read as a file like the package READMEs
const demoReplay = new URL('../../../../../packages/replay-viewer/demo/public/duel.replay.json.gz', import.meta.url)

const standInNames = ['Player A', 'Player B']

type ExampleReplay = { id: string; match: { players: ReplayPlayerInput[] }; timeline: ReplayTimelineInput }

function isReplay(value: unknown): value is ExampleReplay {
  return typeof value === 'object' && value !== null && 'state' in value && value.state === 'ready'
}

// the match is a real one, so it and its players get stand-in names
function withStandInNames(replay: ExampleReplay): ExampleReplay {
  const players = replay.match.players.map((player, index) => ({
    ...player,
    name: standInNames[index],
    brawlhallaId: index + 1,
  }))

  return { ...replay, id: 'example', match: { ...replay.match, players } }
}

async function readDemoReplay(): Promise<ExampleReplay> {
  const packed = await Bun.file(demoReplay).bytes()
  const replay: unknown = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(packed)))

  if (!isReplay(replay)) {
    throw new Error(`read the docs player's match: ${demoReplay.pathname} is not a ready replay`)
  }

  return replay
}

async function readExampleReplay(): Promise<Uint8Array<ArrayBuffer>> {
  return Bun.gzipSync(JSON.stringify(withStandInNames(await readDemoReplay())))
}

export async function readExampleTimeline(): Promise<ReplayTimelineInput> {
  return (await readDemoReplay()).timeline
}

let exampleReplay: Promise<Uint8Array<ArrayBuffer>> | undefined

// gzipped JSON, read once, when a reader first plays it
export function loadExampleReplay(): Promise<Uint8Array<ArrayBuffer>> {
  exampleReplay ??= readExampleReplay().catch((error: unknown) => {
    exampleReplay = undefined
    throw error
  })

  return exampleReplay
}
