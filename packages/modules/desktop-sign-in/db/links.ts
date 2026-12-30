import type { Sql } from '@brawltome/foundation'
import type { ApproveOutcome, DenyOutcome, LinkDecision, LinkStatus, LinkView, StartedLink } from '../domain/links'
import { LINK_LIFETIME_SECONDS } from '../domain/links'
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

export async function readLink(sql: Sql, userCode: UserCode): Promise<LinkView> {
  const [link] = await sql<LinkView[]>`
    SELECT status, user_code AS "userCode", device_name AS "deviceName", expires_at AS "expiresAt"
    FROM desktop_sign_in.link_requests
    WHERE user_code = ${userCode} AND expires_at > clock_timestamp()
  `

  return link ?? { status: 'expired' }
}

export async function approveLink(sql: Sql, decision: LinkDecision): Promise<ApproveOutcome> {
  if (await decideLink(sql, 'approved', decision)) {
    return 'approved'
  }

  const { status } = await readLink(sql, decision.userCode)

  return isApproved(status) ? 'alreadyApproved' : 'expired'
}

export async function denyLink(sql: Sql, decision: LinkDecision): Promise<DenyOutcome> {
  if (await decideLink(sql, 'denied', decision)) {
    return 'denied'
  }

  const { status } = await readLink(sql, decision.userCode)

  if (status === 'denied') {
    return 'denied'
  }

  return isApproved(status) ? 'alreadyApproved' : 'expired'
}

// false when the link is no longer waiting: the first decision stands
async function decideLink(sql: Sql, status: 'approved' | 'denied', decision: LinkDecision): Promise<boolean> {
  const decided = await sql`
    UPDATE desktop_sign_in.link_requests SET status = ${status}, account_id = ${decision.accountId}
    WHERE user_code = ${decision.userCode} AND status = 'waiting' AND expires_at > clock_timestamp()
  `

  return decided.count > 0
}

function isApproved(status: LinkView['status']): boolean {
  return status === 'approved' || status === 'claimed'
}
