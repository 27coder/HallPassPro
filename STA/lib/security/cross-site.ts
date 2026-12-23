/** True when a browser says that another website sent this request. */
export function isCrossSite(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')
  if (site) return site !== 'same-origin' && site !== 'none'

  // Older browsers only send Origin. Without either one it isn't a browser,
  // so there is no logged-in person to trick.
  const origin = headers.get('origin')
  if (!origin) return false
  try {
    const { host } = new URL(origin)
    // Behind a proxy, Host can be an internal address, so our own public address counts too.
    const ours = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).host : null
    return host !== headers.get('host') && host !== ours
  } catch {
    return true
  }
}
