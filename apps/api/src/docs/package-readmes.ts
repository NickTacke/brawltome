export type PackageReadmes = { 'api-client': string; 'replay-viewer': string; 'replay-core': string }

// read as files, not imported: the app may not depend on a published package, only show its README
const packagesFolder = new URL('../../../../packages/', import.meta.url)

async function readPackageReadme(name: keyof PackageReadmes): Promise<string> {
  const file = Bun.file(new URL(`${name}/README.md`, packagesFolder))

  if (!(await file.exists())) {
    throw new Error(`read the README of @brawltome/${name}: no file at ${file.name}`)
  }

  return file.text()
}

export async function readPackageReadmes(): Promise<PackageReadmes> {
  const [apiClient, replayViewer, replayCore] = await Promise.all([
    readPackageReadme('api-client'),
    readPackageReadme('replay-viewer'),
    readPackageReadme('replay-core'),
  ])

  return { 'api-client': apiClient, 'replay-viewer': replayViewer, 'replay-core': replayCore }
}
