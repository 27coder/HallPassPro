// Next.js runs this once, before the first request.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { stopIfUnsafe } = await import('./lib/security/settings')
    stopIfUnsafe()
    const { connectCloudSqlOrStop } = await import('./lib/cloud-sql')
    await connectCloudSqlOrStop()
  }
}
