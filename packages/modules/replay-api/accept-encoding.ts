// the replay data is kept gzipped, so it goes out as it is to a client that takes gzip and unpacked to one that
// doesn't. RFC 9110: a caller that sends no Accept-Encoding takes any coding

/** Whether the caller's Accept-Encoding allows a gzipped body. */
export function acceptsGzip(acceptEncoding: string | undefined): boolean {
  if (acceptEncoding === undefined) {
    return true
  }

  const qualities = new Map(acceptEncoding.split(',').map(codingQuality))
  const gzip = qualities.get('gzip') ?? qualities.get('*')

  return gzip !== undefined && gzip > 0
}

// `gzip`, `gzip;q=0.5`, `*;q=0`: the coding, then its quality, 1 when it names none
function codingQuality(coding: string): [string, number] {
  const [name = '', ...parameters] = coding.trim().split(';')
  const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith('q='))

  if (quality === undefined) {
    return [name.toLowerCase(), 1]
  }

  const weight = Number(quality.slice('q='.length))

  return [name.toLowerCase(), Number.isFinite(weight) ? weight : 0]
}
