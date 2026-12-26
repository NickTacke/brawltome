import type { ArtFetch } from './art-options'

// the match's art and what stands in for it both read the art's manifest. askingOnce fetches as fetch does, but asks
// for that one address once and gives each reader its own copy of the answer. an answer that failed is forgotten, so
// asking again asks the store again
export function askingOnce(sharedUrl: string | undefined): ArtFetch {
  let asked: Promise<Response> | undefined

  const ask = (url: string) => {
    // without a reader's signal, so one of them giving up never fails the other
    const answer = fetch(url)

    const forget = () => {
      if (asked === answer) {
        asked = undefined
      }
    }

    asked = answer
    answer.then((response) => (response.ok ? undefined : forget()), forget)

    return answer
  }

  return async (url, init) => {
    if (url !== sharedUrl) {
      return fetch(url, init)
    }

    const response = await (asked ?? ask(url))

    init?.signal?.throwIfAborted()

    return response.clone()
  }
}
