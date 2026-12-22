import { z } from 'zod'
import type { PatchNotes } from '../patch-releases'

// the patch notes on brawlhalla.com, which name their patch in the title

const postsUrl = new URL('https://cms.brawlhalla.com/wp-json/wp/v2/posts')

// 20 posts go back about a year
postsUrl.search = new URLSearchParams({ categories: '15', per_page: '20', _fields: 'date_gmt,title' }).toString()

const timeoutMs = 10_000

const postsSchema = z.array(
  z.object({ date_gmt: z.iso.datetime({ local: true }), title: z.object({ rendered: z.string() }) }),
)

// `Bloomhalla 2026 &#8211; Patch 10.05`, `Patch Notes 9.13 (Part 2)` and, now and then, just `Celebration! – 10.00`
const patchInTitle = /(?:patch(?: notes)?:?|–|—|&#8211;|&#8212;|-)\s+v?(\d{1,2}\.\d{2})\b/i

// `Patch 9.07 Balance Preview` comes out a week or more ahead, but `Challenges Preview Update – Patch 9.02` is the notes
const previewTitle = /\b(?:patch|balance) preview\b/i

export function patchOfTitle(title: string): string | null {
  return previewTitle.test(title) ? null : (patchInTitle.exec(title)?.[1] ?? null)
}

export async function readPatchNotes(): Promise<PatchNotes[]> {
  const response = await fetch(postsUrl, { signal: AbortSignal.timeout(timeoutMs) })

  if (!response.ok) {
    throw new Error(`read patch notes: brawlhalla.com answered ${response.status}`)
  }

  const posts = postsSchema.parse(await response.json())

  const notes = posts.flatMap((post) => {
    const patch = patchOfTitle(post.title.rendered)

    return patch ? [{ patch, postedAt: new Date(`${post.date_gmt}Z`) }] : []
  })

  if (notes.length === 0) {
    throw new Error(`read patch notes: none of the ${posts.length} posts on brawlhalla.com names a patch`)
  }

  return notes
}
