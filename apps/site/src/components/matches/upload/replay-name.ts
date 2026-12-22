// `[11.02] Shrek'sSwamp (2).replay` names its map
export function replayName(fileName: string | null): string {
  const bare = (fileName ?? 'Replay').replace(/^\[[^\]]*\]\s*/, '').replace(/( \(\d+\))?\.replay$/, '')

  return bare.replaceAll(/([a-z])(of|the)([A-Z])/g, '$1 $2 $3').replaceAll(/([a-z])([A-Z])/g, '$1 $2')
}
