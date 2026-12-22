// stands in for `bhnative replay <game folder> --stdin` and `bhnative replay --library <library.json> --stdin` in
// tests: a game folder's name is its patch, and each replay file's text says what to answer: ok, old (a 10.09 replay),
// ancient (an 8.15 one), crash, slow, old-slow, hang, hang-old (a 10.09 replay that hangs once its game plays it), old-not-ready (a 10.09 replay whose game doesn't start)
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

const versions: Record<string, number> = { '11.00': 271, '10.09': 270, '8.15': 244 }

const replayPatches: Record<string, string> = {
  old: '10.09',
  'hang-old': '10.09',
  'old-slow': '10.09',
  'old-not-ready': '10.09',
  ancient: '8.15',
}

const readyDelayMs = Number(process.env.FAKE_READY_DELAY_MS ?? 50)

const isLibrary = process.argv[3] === '--library'
const source = process.argv[isLibrary ? 4 : 3] ?? ''

function playedLine(replay: string, patch: string): string {
  return JSON.stringify({ replay, exit: 0, patch, format: 1, stats: { ReplayVersion: versions[patch] ?? 0 } })
}

function refusedLine(replay: string, patch: string): string {
  const replayVersion = String(versions[patch])

  if (isLibrary) {
    return JSON.stringify({ replay, exit: 3, error: 'no game for this version', replayVersion })
  }

  const gameVersion = String(versions[basename(source)] ?? 0)

  return JSON.stringify({ replay, exit: 3, error: 'another patch', replayVersion, gameVersion })
}

// what a build from before libraries does
if (isLibrary && process.env.FAKE_KNOWS_NO_LIBRARY) {
  console.error('usage: bhnative replay <game folder> ...')
  process.exit(2)
}

// a game folder or library that isn't there makes the start fail, like a real missing patch
if (!existsSync(source)) {
  process.exit(2)
}

const ownPatches: string[] = isLibrary
  ? JSON.parse(readFileSync(source, 'utf8')).games.map((game: { patch: string }) => game.patch)
  : [basename(source)]

await Bun.sleep(readyDelayMs)

console.error(
  isLibrary
    ? `the library is ready with ${ownPatches.length} games; reading replay paths, one a line`
    : 'the game has started; reading replay paths, one a line',
)

for await (const chunk of Bun.stdin.stream()) {
  for (const path of new TextDecoder().decode(chunk).split('\n').filter(Boolean)) {
    const replay = basename(path)
    const content = readFileSync(path, 'utf8').trim()

    if (content === 'crash') {
      process.exit(9)
    }

    // a replay that names no patch is one of the process's own
    const patch = replayPatches[content] ?? ownPatches[0] ?? ''

    if (!ownPatches.includes(patch)) {
      console.log(refusedLine(replay, patch))

      continue
    }

    if (content.endsWith('slow')) {
      await Bun.sleep(700)
    }

    // never answers, like a game stuck in a loop
    if (content.startsWith('hang')) {
      await new Promise<never>(() => {})
    }

    if (content.endsWith('not-ready')) {
      console.log(JSON.stringify({ replay, exit: 7, error: "it isn't the build that was added: add it again" }))

      continue
    }

    console.log(playedLine(replay, patch))
  }
}
