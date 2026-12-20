export type Visitor = {
  headers: Record<string, string>
  refreshTrust: string | undefined
  keepRefreshTrust: (token: string) => void
}

type IngressEvidence = {
  realIp: string | undefined
  cloudflareIp: string | undefined
  peerIp: string | undefined
  userAgent: string | undefined
}

// the api reads these names only from a caller holding the internal secret, and picks the address to charge with
// the same cloudflare rule it uses for its own ingress
export function visitorHeaders({ realIp, cloudflareIp, peerIp, userAgent }: IngressEvidence): Record<string, string> {
  const headers: Record<string, string> = {}
  // traefik replaces x-real-ip with the address that connected to it; without traefik, that address is the peer
  const ingressPeer = realIp ?? peerIp

  if (ingressPeer) {
    headers['x-visitor-real-ip'] = ingressPeer
  }

  if (cloudflareIp) {
    headers['x-visitor-cf-connecting-ip'] = cloudflareIp
  }

  // lets the api leave crawlers out of the view counts
  if (userAgent) {
    headers['x-visitor-user-agent'] = userAgent
  }

  return headers
}
