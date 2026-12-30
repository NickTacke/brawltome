import type { Sql } from '@brawltome/foundation'
import type { ApproveOutcome, DenyOutcome, LinkDecision, LinkStatus, LinkView, StartedLink } from '../domain/links'
import { APPROVAL_LIFETIME_SECONDS, LINK_LIFETIME_SECONDS } from '../domain/links'
import type { Secret } from '../domain/secrets'
import { generateSecret, hashSecret } from '../domain/secrets'
import type { UserCode } from '../domain/user-codes'
import { generateUserCode } from '../domain/user-codes'

const maxCodeAttempts = 3

// a code can be taken by a link that isn't pruned yet
export async function startLink(sql: Sql, deviceName: string, generateCode = generateUserCode): Promise<StartedLink> {
  await pruneLinks(sql)

  const deviceSecret = generateSecret()

  for (let attempt = 0; attempt < maxCodeAttempts; attempt++) {
    const userCode = generateCode()

    if (await insertLink(sql, { deviceSecret, userCode, deviceName })) {
      return { deviceSecret, userCode }
    }
  }

  throw new Error(`start a desktop link: ${maxCodeAttempts} codes in a row were taken`)
}

async function pruneLinks(sql: Sql): Promise<void> {
  await sql`DELETE FROM desktop_sign_in.link_requests WHERE created_at < clock_timestamp() - interval '1 day'`
}

async function insertLink(sql: Sql, link: StartedLink & { deviceName: string }): Promise<boolean> {
  const inserted = await sql`
    INSERT INTO desktop_sign_in.link_requests (secret_hash, user_code, device_name, expires_at)
    VALUES (
      ${hashSecret(link.deviceSecret)}, ${link.userCode}, ${link.deviceName},
      clock_timestamp() + make_interval(secs => ${LINK_LIFETIME_SECONDS})
    )
    ON CONFLICT (user_code) DO NOTHING
  `

  return inserted.count > 0
}

export type PolledLink = { status: 'waiting' } | { status: Exclude<LinkStatus, 'waiting'>; accountId: string }

// null when the link was never made or its time is over
export async function findPolledLink(sql: Sql, deviceSecret: Secret): Promise<PolledLink | null> {
  const [link] = await sql<PolledLink[]>`
    SELECT status, account_id AS "accountId"
    FROM desktop_sign_in.link_requests
    WHERE secret_hash = ${hashSecret(deviceSecret)} AND expires_at > clock_timestamp()
  `

  return link ?? null
}

// one statement, so of two polls at once the second waits for the first and then finds the link claimed. null when
// there was nothing left to claim
export async function claimLink(sql: Sql, deviceSecret: Secret): Promise<Secret | null> {
  const token = generateSecret()

  const stored = await sql`
    WITH claimed AS (
      UPDATE desktop_sign_in.link_requests SET status = 'claimed'
      WHERE secret_hash = ${hashSecret(deviceSecret)} AND status = 'approved' AND expires_at > clock_timestamp()
      RETURNING account_id, device_name
    )
    INSERT INTO desktop_sign_in.tokens (token_hash, account_id, device_name)
    SELECT ${hashSecret(token)}, account_id, device_name FROM claimed
  `

  return stored.count > 0 ? token : null
}

type LinkRow = Extract<LinkView, { userCode: UserCode }> & { isOwn: boolean }

// as this account sees it. one whose app has its token still says so after its time
export async function readLink(sql: Sql, { userCode, accountId }: LinkDecision): Promise<LinkView> {
  const [row] = await sql<LinkRow[]>`
    SELECT status, user_code AS "userCode", device_name AS "deviceName", expires_at AS "expiresAt",
      account_id IS NOT DISTINCT FROM ${accountId}::uuid AS "isOwn"
    FROM desktop_sign_in.link_requests
    WHERE user_code = ${userCode} AND (expires_at > clock_timestamp() OR status = 'claimed')
  `

  if (!row) {
    return { status: 'expired' }
  }

  const { isOwn, ...link } = row

  return isApproved(link.status) && !isOwn ? { status: 'takenByAnother' } : link
}

export async function approveLink(sql: Sql, decision: LinkDecision): Promise<ApproveOutcome> {
  // the app may be waiting out a rate limit, so an approval in the last seconds still has to reach it
  const approved = await sql`
    UPDATE desktop_sign_in.link_requests
    SET status = 'approved', account_id = ${decision.accountId},
      expires_at = greatest(expires_at, clock_timestamp() + make_interval(secs => ${APPROVAL_LIFETIME_SECONDS}))
    WHERE user_code = ${decision.userCode} AND status = 'waiting' AND expires_at > clock_timestamp()
  `

  if (approved.count > 0) {
    return 'approved'
  }

  const { status } = await readLink(sql, decision)

  if (status === 'takenByAnother') {
    return status
  }

  return isApproved(status) ? 'approved' : 'expired'
}

// also takes back the account's own approval, as long as the app hasn't fetched its token
export async function denyLink(sql: Sql, decision: LinkDecision): Promise<DenyOutcome> {
  const { userCode, accountId } = decision

  const denied = await sql`
    UPDATE desktop_sign_in.link_requests SET status = 'denied', account_id = ${accountId}
    WHERE user_code = ${userCode} AND expires_at > clock_timestamp()
      AND (status = 'waiting' OR (status = 'approved' AND account_id = ${accountId}))
  `

  if (denied.count > 0) {
    return 'denied'
  }

  const { status } = await readLink(sql, decision)

  if (status === 'denied' || status === 'takenByAnother') {
    return status
  }

  return isApproved(status) ? 'alreadyApproved' : 'expired'
}

function isApproved(status: LinkView['status']): boolean {
  return status === 'approved' || status === 'claimed'
}
