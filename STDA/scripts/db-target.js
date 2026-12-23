const path = require('path')
const { PrismaClient } = require('@prisma/client')
const { connectCloudSql, readSettings } = require('../lib/cloud-sql')

// Load .env now: Prisma only does it on first connect, after the target must be shown.
// Variables already in the environment win, as they do for Prisma.
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

// "user@host/database" for DATABASE_URL, never including the password.
// For Cloud SQL the host is its connection name: "user@project:region:instance/database".
function databaseTarget() {
  const { url, instance } = readSettings()
  return `${decodeURIComponent(url.username)}@${instance ?? url.host}/${decodeURIComponent(url.pathname.slice(1))}`
}

// The target is read once, because connecting to Cloud SQL changes DATABASE_URL.
/** Runs main(prisma, target), and always closes the connection. */
async function withDatabase(main) {
  let prisma
  let close
  try {
    const target = databaseTarget()
    close = await connectCloudSql()
    prisma = new PrismaClient()
    await main(prisma, target)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  } finally {
    await prisma?.$disconnect()
    close?.()
  }
}

module.exports = { databaseTarget, withDatabase }
