// the reader as it is now and the one published viewers bundle. art the writer stores has to pass the tests with both
import { drawObject, drawPlayer, isReady, loadReplay } from '..'
import { readArtGroup, readManifest } from '../src/read.ts'
import * as publishedReader from './published-reader/index.ts'

export type Reader = {
  loadReplay: typeof loadReplay
  drawPlayer: typeof drawPlayer
  drawObject: typeof drawObject
  isReady: typeof isReady
  readArtGroup: typeof readArtGroup
  readManifest: typeof readManifest
}

export const current: Reader = { loadReplay, drawPlayer, drawObject, isReady, readArtGroup, readManifest }

// the same classes declared a second time, which is all that keeps the types apart
export const published = publishedReader as unknown as Reader

export const readers: Array<[string, Reader]> = [
  ['the reader as it is', current],
  ['the reader published viewers bundle', published],
]
