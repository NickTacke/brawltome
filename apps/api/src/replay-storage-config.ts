import type { ArtHosts } from '@brawltome/replays'
import type { S3ObjectStoreOptions } from '@brawltome/s3'

export type ReplayConfig = {
  workerToken: string
  // null when no R2 setting is given at all: local development without a bucket, where replays stay off
  storage: S3ObjectStoreOptions | null
  // the public art bucket and the addresses its files and matches' art packs are served at; null when no ART_ setting
  // is given, and then no art is exported
  art: { storage: S3ObjectStoreOptions; hosts: ArtHosts } | null
}

// where the api serves art packs, under PUBLIC_API_URL
export const MATCH_ART_PATH = '/match-art'

type Env = Record<string, string | undefined>

const storageNames = ['R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const
const artNames = ['ART_R2_BUCKET', 'ART_R2_ACCESS_KEY_ID', 'ART_R2_SECRET_ACCESS_KEY', 'ART_BASE_URL'] as const

export function readReplayStorageConfig(env: Env): ReplayConfig {
  const workerToken = env.REPLAY_WORKER_TOKEN

  if (!workerToken || Buffer.byteLength(workerToken) < 32) {
    throw new Error('REPLAY_WORKER_TOKEN must be set and at least 32 bytes')
  }

  const storage = readStorage(env)

  return {
    workerToken,
    storage,
    art: readArt(env, storage),
  }
}

function readStorage(env: Env): S3ObjectStoreOptions | null {
  const missing = storageNames.filter((name) => !env[name])

  if (missing.length === storageNames.length) {
    return null
  }

  if (missing.length > 0) {
    throw new Error(`replay storage needs ${missing.join(', ')} as well`)
  }

  return {
    endpoint: requireSetting(env, 'R2_ENDPOINT'),
    bucket: requireSetting(env, 'R2_BUCKET'),
    accessKeyId: requireSetting(env, 'R2_ACCESS_KEY_ID'),
    secretAccessKey: requireSetting(env, 'R2_SECRET_ACCESS_KEY'),
  }
}

function readArt(env: Env, storage: S3ObjectStoreOptions | null): ReplayConfig['art'] {
  const missing = artNames.filter((name) => !env[name])

  if (missing.length === artNames.length) {
    return null
  }

  if (missing.length > 0) {
    throw new Error(`the art bucket needs ${missing.join(', ')} as well`)
  }

  // the art bucket lives on the same R2 account, so it takes the replays bucket's endpoint
  if (!storage) {
    throw new Error('the art bucket needs the replays bucket too, R2_ENDPOINT and the rest')
  }

  return {
    storage: {
      endpoint: storage.endpoint,
      bucket: requireSetting(env, 'ART_R2_BUCKET'),
      accessKeyId: requireSetting(env, 'ART_R2_ACCESS_KEY_ID'),
      secretAccessKey: requireSetting(env, 'ART_R2_SECRET_ACCESS_KEY'),
    },
    hosts: {
      files: readAddress('ART_BASE_URL', requireSetting(env, 'ART_BASE_URL')),
      packs: `${readAddress('PUBLIC_API_URL', requireSetting(env, 'PUBLIC_API_URL'))}${MATCH_ART_PATH}`,
    },
  }
}

type SettingName = (typeof storageNames)[number] | (typeof artNames)[number] | 'PUBLIC_API_URL'

// readStorage and readArt check their whole group is set before they read it
function requireSetting(env: Env, name: SettingName): string {
  const value = env[name]

  if (!value) {
    throw new Error(`${name} must be set`)
  }

  return value
}

// https, or http on this machine for local development
function readAddress(name: SettingName, value: string): string {
  const url = URL.canParse(value) ? new URL(value) : null
  const isLocal = url?.protocol === 'http:' && url.hostname === 'localhost'

  if (url?.protocol !== 'https:' && !isLocal) {
    throw new Error(`${name} must be an https address, not ${value}`)
  }

  // the api joins art paths to it with a slash of its own
  return value.replace(/\/+$/, '')
}
