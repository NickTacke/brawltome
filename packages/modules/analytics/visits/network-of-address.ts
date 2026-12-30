import { isIP } from 'node:net'

function expandIpv6(address: string): string[] {
  const [head, tail = ''] = address.toLowerCase().split('::')
  const headGroups = head ? head.split(':') : []
  const tailGroups = tail ? tail.split(':') : []
  const missing = 8 - headGroups.length - tailGroups.length

  return [...headGroups, ...Array.from({ length: missing }, () => '0'), ...tailGroups]
}

// devices rotate the last 64 bits of an ipv6 address for privacy, often several times a day, while the network
// part stays with the household, so only that part tells visitors apart
export function networkOfAddress(address: string): string {
  const isIpv6 = isIP(address) === 6
  const isMappedIpv4 = address.toLowerCase().startsWith('::ffff:') && address.includes('.')

  if (!isIpv6 || isMappedIpv4) {
    return address
  }

  const network = expandIpv6(address).slice(0, 4)

  return `${network.map((group) => Number.parseInt(group, 16).toString(16)).join(':')}::/64`
}
