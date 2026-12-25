// numbers the site's components show or count with. kept apart from the schemas, so the browser can read them without
// loading zod
export const MAX_PINNED_PLAYERS = 20

export const MAX_API_KEYS = 5

// one request carries at most this many files; the site sends a dropped batch in chunks of it
export const MAX_REPLAYS_PER_UPLOAD = 20
