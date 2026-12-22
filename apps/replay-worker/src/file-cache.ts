// the art files read last, up to maxBytes together. matches of a patch share most of the files they are drawn from,
// and the api never overwrites a stored file, so a copy stays good. a file deleted from the bucket by hand can come
// back different under the same path; whoever sends it again must forget the copy
export class FileCache {
  // oldest use first
  private readonly files = new Map<string, Uint8Array>()
  private bytes = 0

  constructor(private readonly maxBytes: number) {}

  async read(path: string, load: () => Promise<Uint8Array>): Promise<Uint8Array> {
    const kept = this.files.get(path)

    if (kept) {
      this.files.delete(path)
      this.files.set(path, kept)

      return kept
    }

    const loaded = await load()

    this.keep(path, loaded)

    return loaded
  }

  forget(path: string): void {
    this.bytes -= this.files.get(path)?.byteLength ?? 0
    this.files.delete(path)
  }

  private keep(path: string, file: Uint8Array): void {
    if (file.byteLength > this.maxBytes || this.files.has(path)) {
      return
    }

    this.files.set(path, file)
    this.bytes += file.byteLength

    for (const [oldest, { byteLength }] of this.files) {
      if (this.bytes <= this.maxBytes) {
        return
      }

      this.files.delete(oldest)
      this.bytes -= byteLength
    }
  }
}
