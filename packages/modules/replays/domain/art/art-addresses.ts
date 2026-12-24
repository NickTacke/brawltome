import { ART_PACK_FILE, MATCH_ART_FOLDER } from '../keys'

// where a match's art is loaded from. a manifest stored by itself is read from the art bucket's own host, like every
// file it names. a pack is served by the api, which hands out the files in it and redirects to the art host for the
// rest, so whoever plays the match loads both the same way

export type ArtHosts = {
  // the art bucket's own address
  files: string
  // the api's address for packs, which carries on with the match and the export attempt
  packs: string
}

export type ArtAddresses = { manifestUrl: string | null; baseUrl: string }

export function artAddressesOf(key: string | null, hosts: ArtHosts): ArtAddresses {
  if (!key) {
    return { manifestUrl: null, baseUrl: hosts.files }
  }

  const attempt = packAttemptOf(key)

  if (!attempt) {
    return { manifestUrl: `${hosts.files}/${key}`, baseUrl: hosts.files }
  }

  // ends in a slash, so a path joined to it by the url rules keeps the attempt
  const baseUrl = `${hosts.packs}/${attempt}/`

  return { manifestUrl: `${baseUrl}manifest.json`, baseUrl }
}

// <match id>/<build>-<lease>, or null for a manifest stored by itself
function packAttemptOf(key: string): string | null {
  const suffix = `/${ART_PACK_FILE}`

  if (!key.endsWith(suffix)) {
    return null
  }

  return key.slice(`${MATCH_ART_FOLDER}/`.length, -suffix.length)
}
