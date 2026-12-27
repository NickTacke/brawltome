import { describe, expect, test } from 'bun:test'
import { createFiles } from '../src/files'
import { FakeContext } from './fake-audio'

const MB = 1024 * 1024

// a decoder whose files take as many MB as their name says
function filesWithSizes() {
  const decoded: string[] = []
  const context = new FakeContext()

  context.decodeAudioData = (bytes) => {
    const name = new TextDecoder().decode(bytes)

    decoded.push(name)

    return Promise.resolve({ name, duration: 1, length: (Number(name.split('-')[1]) * MB) / 4, numberOfChannels: 1 })
  }

  const files = createFiles({
    context: context as unknown as BaseAudioContext,
    urlOf: (file) => file,
    onError: (error) => {
      throw error
    },
    fetchBytes: (url) => Promise.resolve(new TextEncoder().encode(url).buffer),
  })

  return { files, decoded }
}

const settle = () => Bun.sleep(0)

describe('createFiles', () => {
  test('keeps all that is needed next, also when the music alone takes the room', async () => {
    const { files, decoded } = filesWithSizes()
    const sounds = ['hit-10', 'swing-10', 'jump-10']

    for (let frame = 0; frame < 3; frame++) {
      files.prepare('music', ['music-60'])
      files.prepare('sounds', sounds)
      await settle()
    }

    expect(sounds.filter((file) => !files.ready(file))).toEqual([])
    expect(files.ready('music-60')).toBeDefined()
    // each once, not again and again
    expect(decoded).toHaveLength(4)
  })

  test('drops what was used longest ago once it is no longer needed', async () => {
    const { files } = filesWithSizes()

    files.prepare('sounds', ['old-30'])
    await settle()
    files.prepare('sounds', ['new-30'])
    await settle()
    expect(files.ready('old-30')).toBeDefined()

    files.prepare('sounds', ['next-30'])
    await settle()
    expect(files.ready('new-30')).toBeUndefined()
    expect(files.ready('next-30')).toBeDefined()
  })

  test('tells once of files that fail together, and gets them again when asked to', async () => {
    const errors: string[] = []
    let isDown = true

    const files = createFiles({
      context: new FakeContext() as unknown as BaseAudioContext,
      urlOf: (file) => file,
      onError: (error) => errors.push(error.message),
      fetchBytes: (url) =>
        isDown ? Promise.reject(new Error(`no ${url}`)) : Promise.resolve(new TextEncoder().encode(url).buffer),
    })

    files.fetch(['hit', 'jump'])
    await settle()
    files.prepare('sounds', ['hit', 'jump'])
    await settle()
    expect(errors).toEqual(['no hit'])
    expect(files.ready('hit')).toBeUndefined()

    isDown = false
    files.retry()
    files.prepare('sounds', ['hit'])
    await settle()
    expect(files.ready('hit')).toBeDefined()
  })
})
