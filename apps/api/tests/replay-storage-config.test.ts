import { describe, expect, test } from 'bun:test'
import { readReplayStorageConfig } from '../src/replay-storage-config'

const token = 'replay-worker-token-for-tests-32-bytes-long'

const complete = {
  REPLAY_WORKER_TOKEN: token,
  R2_ENDPOINT: 'https://75bca8c1b0af15912e4f9efdbde6ec32.r2.cloudflarestorage.com',
  R2_BUCKET: 'brawltome-replays',
  R2_ACCESS_KEY_ID: 'key-id',
  R2_SECRET_ACCESS_KEY: 'secret',
}

describe('replay settings', () => {
  test('reads a complete set', () => {
    expect(readReplayStorageConfig(complete)).toEqual({
      workerToken: token,
      storage: {
        endpoint: complete.R2_ENDPOINT,
        bucket: 'brawltome-replays',
        accessKeyId: 'key-id',
        secretAccessKey: 'secret',
      },
      art: null,
    })
  })

  test('reads the art bucket, on the same R2 account as the replays', () => {
    const withArt = {
      ...complete,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'https://art.brawltome.app',
      PUBLIC_API_URL: 'https://api.brawltome.app',
    }

    expect(readReplayStorageConfig(withArt).art).toEqual({
      storage: {
        endpoint: complete.R2_ENDPOINT,
        bucket: 'brawltome-art',
        accessKeyId: 'art-key-id',
        secretAccessKey: 'art-secret',
      },
      hosts: { files: 'https://art.brawltome.app', packs: 'https://api.brawltome.app/match-art' },
    })
  })

  test('half an art bucket setup is refused', () => {
    expect(() => readReplayStorageConfig({ ...complete, ART_R2_BUCKET: 'brawltome-art' })).toThrow('ART_BASE_URL')
  })

  test('an art bucket without the api address that serves its packs is refused', () => {
    const withArt = {
      ...complete,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'https://art.brawltome.app',
    }

    expect(() => readReplayStorageConfig(withArt)).toThrow('PUBLIC_API_URL')
  })

  test('an art bucket without the replays bucket is refused', () => {
    const artOnly = {
      REPLAY_WORKER_TOKEN: token,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'https://art.brawltome.app',
      PUBLIC_API_URL: 'https://api.brawltome.app',
    }

    expect(() => readReplayStorageConfig(artOnly)).toThrow('R2_ENDPOINT')
  })

  test('an art base url ending in a slash is read without it, so art addresses join with one', () => {
    const withArt = {
      ...complete,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'https://art.brawltome.app/',
      PUBLIC_API_URL: 'https://api.brawltome.app/',
    }

    expect(readReplayStorageConfig(withArt).art?.hosts).toEqual({
      files: 'https://art.brawltome.app',
      packs: 'https://api.brawltome.app/match-art',
    })
  })

  test('a public api url may be http on this machine, and nowhere else', () => {
    const withArt = {
      ...complete,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'https://art.brawltome.app',
    }

    const local = readReplayStorageConfig({ ...withArt, PUBLIC_API_URL: 'http://localhost:3001' })
    const remote = { ...withArt, PUBLIC_API_URL: 'http://api.brawltome.app' }

    expect(local.art?.hosts.packs).toBe('http://localhost:3001/match-art')
    expect(() => readReplayStorageConfig(remote)).toThrow('PUBLIC_API_URL')
  })

  test('an art base url that is not https is refused', () => {
    const withArt = {
      ...complete,
      ART_R2_BUCKET: 'brawltome-art',
      ART_R2_ACCESS_KEY_ID: 'art-key-id',
      ART_R2_SECRET_ACCESS_KEY: 'art-secret',
      ART_BASE_URL: 'art.brawltome.app',
      PUBLIC_API_URL: 'https://api.brawltome.app',
    }

    expect(() => readReplayStorageConfig(withArt)).toThrow('ART_BASE_URL')
  })

  test('without any R2 setting there is no storage, so replays stay off in local development', () => {
    expect(readReplayStorageConfig({ REPLAY_WORKER_TOKEN: token }).storage).toBeNull()
  })

  test('half an R2 setup is refused', () => {
    expect(() => readReplayStorageConfig({ ...complete, R2_SECRET_ACCESS_KEY: undefined })).toThrow(
      'R2_SECRET_ACCESS_KEY',
    )
  })

  test('a short worker token is refused', () => {
    expect(() => readReplayStorageConfig({ ...complete, REPLAY_WORKER_TOKEN: 'short' })).toThrow('REPLAY_WORKER_TOKEN')
  })
})
