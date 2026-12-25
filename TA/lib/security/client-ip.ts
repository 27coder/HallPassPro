import { isIPv4, isIPv6 } from 'net'

/** One home or phone gets a huge block of IPv6 addresses, so only the first half says who it is. */
function ipv6Network(ip: string): string {
  const [start, end] = ip.split('%')[0].split('::')
  const groups = start ? start.split(':') : []
  if (end !== undefined) {
    const after = end ? end.split(':') : []
    while (groups.length + after.length < 8) groups.push('0')
    groups.push(...after)
  }
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')
}

/**
 * The visitor's internet address, or null when we can't be sure of it. Visitors can send any
 * header, so this only reads the one that the hosting company always sets itself.
 */
export function clientIp(headers: Record<string, unknown> | undefined): string | null {
  const name = process.env.CLIENT_IP_HEADER?.trim().toLowerCase()
  const value = name && headers?.[name]
  if (typeof value !== 'string') return null
  const ip = value.trim().toLowerCase()
  // An IPv4 address, written as IPv6.
  const mapped = ip.match(/^::ffff:([\d.]+)$/)?.[1]
  if (isIPv4(mapped ?? ip)) return mapped ?? ip
  return isIPv6(ip) ? ipv6Network(ip) : null
}
