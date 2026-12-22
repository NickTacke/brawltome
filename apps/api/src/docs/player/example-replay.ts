import type { ReplayArtInput, ReplayMatchInput, ReplayTimelineInput } from '@brawltome/replay-viewer'

// the match the viewer's demo and the stills show, read as a file like the package READMEs
const demoReplay = new URL('../../../../../packages/replay-viewer/demo/public/duel.replay.json.gz', import.meta.url)

// the file of that match, which its art is looked up by
const exampleDigest = 'sha256:4a03d9fca5808f69e961d05df60ff3b04213c6b9a8d5182686d64ea39a425689'

const standInNames = ['Player A', 'Player B']

type ExampleReplay = {
  id: string
  match: ReplayMatchInput & { isCustom: boolean }
  timeline: ReplayTimelineInput
  art: ReplayArtInput
}

// where the art of a replay file's match is now
export type ReadArt = (digest: string) => Promise<{ manifestUrl: string | null; baseUrl: string | null }>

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

export async function readExampleReplay(): Promise<ExampleReplay> {
  return withStandInNames(await readDemoReplay())
}

type PackedReplay = { manifestUrl: string | null; bytes: Uint8Array<ArrayBuffer> }

// gives the match as gzipped JSON, packed when a reader first plays it and again once its art has moved: a match that
// is drawn again gets a new address and loses the one before. the address in the file is only for an api without an
// art bucket
export function createExampleReplayLoader(readArt: ReadArt): () => Promise<Uint8Array<ArrayBuffer>> {
  let packed: PackedReplay | undefined

  return async () => {
    const { manifestUrl, baseUrl } = await readArt(exampleDigest)

    if (packed?.manifestUrl === manifestUrl) {
      return packed.bytes
    }

    const replay = await readExampleReplay()
    const art = manifestUrl && baseUrl ? { manifestUrl, baseUrl } : replay.art
    const bytes = Bun.gzipSync(JSON.stringify({ ...replay, art }))

    packed = { manifestUrl, bytes }

    return bytes
  }
}
