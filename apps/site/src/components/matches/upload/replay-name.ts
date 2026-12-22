const unnamed = 'Replay'

// `[11.02] Shrek'sSwamp (2).replay` names its map, without the spaces. the small words of a name are told from the end
// of a longer one, as in `RoofTop`, by the letter before them
export function replayName(fileName: string | null): string {
  const bare = (fileName ?? '').replace(/^\[[^\]]*\]\s*/, '').replace(/( \(\d+\))?\.replay$/, '')

  const spaced = bare
    .replaceAll(/(?<=[a-np-z])ofthe(?=[A-Z])/g, ' of the ')
    .replaceAll(/(?<=[a-np-z])(of|the)(?=[A-Z])/g, ' $1 ')
    .replaceAll(/(?<=[a-z]'?)(?=[A-Z])/g, ' ')

  return spaced.trim() || unnamed
}

// the patch the game put in the file's name, null once it was renamed
export function replayPatch(fileName: string | null): string | null {
  const patch = /^\[(\d+\.\d+)\]/.exec(fileName ?? '')?.[1]

  return patch ? `Patch ${patch}` : null
}
