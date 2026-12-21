export type PackageReadmes = { 'api-client': string; 'replay-viewer': string; 'replay-core': string }

// read as files: a package doesn't export its README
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
