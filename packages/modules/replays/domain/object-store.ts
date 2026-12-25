export type ObjectStore = {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>
  get(key: string): Promise<Uint8Array | null>
  // deleting a key that doesn't exist is not an error
  delete(key: string): Promise<void>
}
