/**
 * The visitor's internet address, or null when we can't be sure of it. Visitors can send any
 * header, so this only reads the one that the hosting company always sets itself.
 */
export function clientIp(headers: Record<string, unknown> | undefined): string | null {
  const name = process.env.CLIENT_IP_HEADER?.trim().toLowerCase()
  const value = name && headers?.[name]
  return typeof value === 'string' ? value.trim() || null : null
}
