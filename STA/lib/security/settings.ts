const EXAMPLE_SECRET = 'your-secret-key-here'
const SHORTEST_SECRET = 32

/** What makes these settings unsafe for a real site, or null. Next.js itself would start with any of them. */
export function settingsProblem(env: Record<string, string | undefined>): string | null {
  const secret = env.NEXTAUTH_SECRET ?? ''
  if (secret.length < SHORTEST_SECRET || secret.includes(EXAMPLE_SECRET)) {
    return `NEXTAUTH_SECRET must be a random text of ${SHORTEST_SECRET} or more characters. Anyone who guesses it can log in as anybody.`
  }
  let url
  try {
    url = new URL(env.NEXTAUTH_URL ?? '')
  } catch {
    return 'NEXTAUTH_URL must be the full address of the app, such as https://passes.school.org.'
  }
  const isThisComputer = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !isThisComputer) return 'NEXTAUTH_URL must start with https://.'
  return null
}

/** Stopping tells the hosting that this version doesn't work, so that it keeps the one before. */
export function stopIfUnsafe(): void {
  if (process.env.NODE_ENV !== 'production') return
  const problem = settingsProblem(process.env)
  if (!problem) return
  console.error(`The app did not start: ${problem}`)
  process.exit(1)
}
