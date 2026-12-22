const path = require('path')

// Load .env now: Prisma only does it on first connect, after the target must be shown.
// Variables already in the environment win, as they do for Prisma.
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

// "user@host/database" for DATABASE_URL, never including the password.
function databaseTarget() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Put it in .env.')
  let url
  try {
    url = new URL(process.env.DATABASE_URL)
  } catch {
    // Do not pass the original error on: it contains the whole URL.
    throw new Error('DATABASE_URL is not a valid URL.')
  }
  // ?host= would connect somewhere other than the host shown.
  if (url.searchParams.has('host')) throw new Error('DATABASE_URL with ?host= is not supported.')
  return `${decodeURIComponent(url.username)}@${url.host}/${decodeURIComponent(url.pathname.slice(1))}`
}

module.exports = { databaseTarget }
