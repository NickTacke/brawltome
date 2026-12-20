import type { ApiAlert, PageRecord, RelayState, WebhookAlert, WebhookPayload } from './relay'
import type { Alert } from './render'

// checks for the json the relay reads from Alertmanager, Discord and its own state file

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The webhook's payload, or null when it or one of its alerts isn't shaped like Alertmanager's. */
export function readWebhookPayload(value: unknown): WebhookPayload | null {
  if (!isRecord(value)) {
    return null
  }

  if (value.alerts === undefined) {
    return {}
  }

  const alerts = readList(value.alerts, isWebhookAlert)

  return alerts ? { alerts } : null
}

/** The alerts Alertmanager's API answered with, or null when one isn't shaped like an alert. */
export function readApiAlerts(value: unknown): ApiAlert[] | null {
  return readList(value, isApiAlert)
}

/** The saved state, or null when the file holds something else. */
export function readRelayState(value: unknown): RelayState | null {
  if (!isRecord(value)) {
    return null
  }

  const pages = value.pages === undefined ? {} : readRecordOf(value.pages, isPageRecord)
  const resolved = value.resolved === undefined ? undefined : readRecordOf(value.resolved, isNumber)

  if (!pages || resolved === null) {
    return null
  }

  const { boardMessageId, boardFingerprint, boardEditedAt, clearSince } = value

  if (!isOptional(boardMessageId, isString) || !isOptional(boardFingerprint, isString)) {
    return null
  }

  if (!isOptional(boardEditedAt, isNumber) || !isOptional(clearSince, isNumber)) {
    return null
  }

  return { boardMessageId, boardFingerprint, boardEditedAt, clearSince, pages, resolved }
}

function readList<T>(value: unknown, isItem: (item: unknown) => item is T): T[] | null {
  if (!Array.isArray(value)) {
    return null
  }

  const items: unknown[] = value

  return items.every(isItem) ? items : null
}

function readRecordOf<T>(value: unknown, isItem: (item: unknown) => item is T): Record<string, T> | null {
  if (!isRecord(value)) {
    return null
  }

  const record: Record<string, T> = {}

  for (const [key, item] of Object.entries(value)) {
    if (!isItem(item)) {
      return null
    }

    record[key] = item
  }

  return record
}

function isAlert(value: unknown): value is Alert {
  if (!isRecord(value)) {
    return false
  }

  const { fingerprint, labels, annotations, startsAt, endsAt, generatorURL } = value

  const hasRequired =
    isString(fingerprint) && isStringRecord(labels) && isStringRecord(annotations) && isString(startsAt)

  return hasRequired && isOptional(endsAt, isString) && isOptional(generatorURL, isString)
}

function isWebhookAlert(value: unknown): value is WebhookAlert {
  if (!isRecord(value)) {
    return false
  }

  const isKnownStatus = value.status === 'firing' || value.status === 'resolved'

  return isKnownStatus && isAlert(value)
}

function isApiAlert(value: unknown): value is ApiAlert {
  if (!isRecord(value) || !isRecord(value.status)) {
    return false
  }

  const { state } = value.status
  const isKnownState = state === 'active' || state === 'suppressed' || state === 'unprocessed'

  return isKnownState && isAlert(value)
}

function isPageRecord(value: unknown): value is PageRecord {
  return isRecord(value) && isString(value.messageId) && isAlert(value.alert)
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every(isString)
}

function isOptional<T>(value: unknown, isValue: (item: unknown) => item is T): value is T | undefined {
  return value === undefined || isValue(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number'
}
