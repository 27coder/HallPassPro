// After the first rollout: can a visitor fake their internet address?
// Run from the app folder, connected to the database of that site: node scripts/check-client-ip.js https://the-address
//
// It sends two wrong logins for made-up emails, each with another made-up address in CLIENT_IP_HEADER.
// If the app counts two addresses, it believed them, and the limit per address is worthless.
const crypto = require('crypto')
const { withDatabase } = require('./db-target')

const HEADER = process.env.CLIENT_IP_HEADER || 'x-fah-client-ip'

async function tryLogin(site, address) {
  const start = await fetch(new URL('/api/auth/csrf', site))
  const { csrfToken } = await start.json()
  const cookie = start.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ')
  const email = `check-${crypto.randomUUID()}@example.org`
  const body = new URLSearchParams({ csrfToken, email, password: 'not a real password', json: 'true' })
  await fetch(new URL('/api/auth/callback/credentials', site), {
    method: 'POST',
    headers: { cookie, [HEADER]: address },
    body,
    redirect: 'manual',
  })
  return email
}

async function main(prisma, target) {
  const site = process.argv[2]
  if (!site) throw new Error('Usage: node scripts/check-client-ip.js https://the-address')
  console.log(`Database: ${target}`)

  const begin = new Date()
  // Addresses that are only for examples. Nobody has them.
  const emails = [await tryLogin(site, '192.0.2.1'), await tryLogin(site, '198.51.100.1')]
  const counted = await prisma.loginAttempt.deleteMany({ where: { email: { in: emails } } })
  if (counted.count !== 2) throw new Error('The logins did not arrive. Is this the database of that site?')

  const addresses = await prisma.loginAttempt.count({ where: { email: { startsWith: 'ip:' }, updatedAt: { gte: begin } } })
  if (addresses === 0) console.log(`No address was counted. CLIENT_IP_HEADER isn't set, or ${HEADER} is empty there.`)
  else if (addresses === 1) console.log('Good: both came from one address, so made-up ones are ignored.')
  else console.log(`NOT SAFE: made-up addresses were believed. Remove CLIENT_IP_HEADER from apphosting.yaml. (If others logged in at the same moment, try again.)`)
}

withDatabase(main)
