type BrowserPrivacy = {
  doNotTrack: string | null | undefined
  globalPrivacyControl: boolean | undefined
  // set by browsers that scripts drive, like selenium and playwright
  webdriver: boolean | undefined
}

export function isMeasuringAllowed({ doNotTrack, globalPrivacyControl, webdriver }: BrowserPrivacy): boolean {
  return doNotTrack !== '1' && globalPrivacyControl !== true && webdriver !== true
}

function withoutWww(host: string): string {
  return host.replace(/^www\./, '')
}

// `direct` without a referrer, nothing for this site's own links
export function referrerDomainOf(referrer: string, ownHost: string): string | undefined {
  if (!referrer) {
    return 'direct'
  }

  try {
    const host = withoutWww(new URL(referrer).hostname)

    return host === withoutWww(ownHost) ? undefined : host
  } catch {
    return undefined
  }
}

export function isReloadNavigation(entries: ReadonlyArray<{ type?: string }>): boolean {
  return entries[0]?.type === 'reload'
}

export function randomVisitId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
