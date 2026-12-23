// a replay file is about 25 KB; anything near this size isn't one
export const MAX_REPLAY_BYTES = 2 * 1024 * 1024
export const MAX_PENDING_PER_ACCOUNT = 20
export const MAX_UPLOADS_PER_DAY = 200
export const LEASE_SECONDS = 600
export const MAX_ATTEMPTS = 3
// how long an art job waits after each try but the last, whose failure is for good. R2 once stalled for ten minutes,
// and the tries have to outlast that. an hour's wait would count as a backed-up queue
export const ART_RETRY_WAIT_SECONDS: readonly number[] = [60, 2700]
// how long a patch may go unreported by the worker before its replay files are deleted
export const FILE_GRACE_DAYS = 7
// a line is 180-485 KB raw and a few tens of KB gzipped
export const MAX_LINE_GZIP_BYTES = 8 * 1024 * 1024
export const MAX_LINE_BYTES = 32 * 1024 * 1024
// bounds what one art file upload from the worker holds in memory
export const MAX_ART_FILE_BYTES = 8 * 1024 * 1024
// a match's art pack is about 0.5 MB gzipped, in about 40 files
export const MAX_ART_PACK_BYTES = 16 * 1024 * 1024
export const MAX_ART_PACK_FILES = 500
// 1.7 MB measured
export const MAX_ART_PACK_UNZIPPED_BYTES = 64 * 1024 * 1024
// bounds one missing-files question from the worker
export const MAX_ART_PATHS_PER_CALL = 2000
// how long a match job that waits for its patch's sets stays out of the queue; planning it again takes seconds
export const SET_WAIT_SECONDS = 600
// a merged match keeps answering under its old id, through at most this many merges
export const MAX_MERGE_HOPS = 3
