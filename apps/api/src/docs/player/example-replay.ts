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

// where the art of a replay file's match is now. not-done while the match has no timeline to draw it from
export type ReadArt = (digest: string) => Promise<{ manifestUrl: string | null; baseUrl: string | null } | 'not-done'>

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

async function readKnownArt(readArt: ReadArt): Promise<ReplayArtInput | null> {
  const art = await readArt(exampleDigest)

  if (art === 'not-done' || !art.manifestUrl || !art.baseUrl) {
    return null
  }

  return { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl }
}

type PackedReplay = { manifestUrl: string | null; bytes: Promise<Uint8Array<ArrayBuffer>> }

async function packExampleReplay(art: ReplayArtInput | null): Promise<Uint8Array<ArrayBuffer>> {
  const replay = await readExampleReplay()

  return Bun.gzipSync(JSON.stringify({ ...replay, art: art ?? replay.art }))
}

// gives the match as gzipped JSON, packed when a reader first plays it and again once its art has moved: a match that
// is drawn again gets a new address and loses the one before. while no address is known the last one counts, and
// before that the one in the file
export function createExampleReplayLoader(readArt: ReadArt): () => Promise<Uint8Array<ArrayBuffer>> {
  let packed: PackedReplay | undefined

  return async () => {
    const art = await readKnownArt(readArt)

    if (packed && (!art || packed.manifestUrl === art.manifestUrl)) {
      return packed.bytes
    }

    const current = { manifestUrl: art?.manifestUrl ?? null, bytes: packExampleReplay(art) }

    packed = current

    // a failure isn't kept
    current.bytes.catch(() => {
      if (packed === current) {
        packed = undefined
      }
    })

    return current.bytes
  }
}
