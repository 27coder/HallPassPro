// Makes the database user that the running app uses, or renews its password and rights.
// Run it as the owner of the database, from the app folder, after every migration:
//   APP_DB_USER=... APP_DB_PASSWORD=... node scripts/app-user.js
//
// The owner can drop tables and erase the audit log. The app never needs that, so it gets a user that
// can't: if somebody breaks into the app, the audit log is still there. It can't reach other databases either.
const { withDatabase } = require('./db-target')

// Everything else can be read, added and changed, but not deleted: people are only deactivated.
const RIGHTS = {
  AuditLog: 'SELECT, INSERT',
  LoginAttempt: 'SELECT, INSERT, UPDATE, DELETE',
  EndedSession: 'SELECT, INSERT, UPDATE, DELETE',
  Destination: 'SELECT, INSERT, UPDATE, DELETE',
}
const USUAL = 'SELECT, INSERT, UPDATE'
const NOT_FOR_THE_APP = ['_prisma_migrations']

async function main(prisma, target) {
  const user = process.env.APP_DB_USER ?? ''
  const password = process.env.APP_DB_PASSWORD ?? ''
  // They become part of the SQL below, so only characters that can't end it.
  if (!/^[a-z][a-z0-9_]{2,50}$/.test(user)) throw new Error('APP_DB_USER must be small letters, digits and _.')
  if (!/^[A-Za-z0-9]{32,}$/.test(password)) throw new Error('APP_DB_PASSWORD must be 32 or more letters and digits.')

  const [{ owner, database }] = await prisma.$queryRaw`SELECT current_user::text AS owner, current_database()::text AS database`
  if (owner === user) throw new Error('APP_DB_USER must not be the owner of the database.')
  const tables = await prisma.$queryRaw`SELECT tablename::text AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`
  if (!tables.some(({ name }) => name === 'AuditLog')) throw new Error('This database has no tables yet. Run the migrations first.')
  const [exists] = await prisma.$queryRaw`SELECT 1 FROM pg_roles WHERE rolname = ${user}`

  await prisma.$transaction([
    prisma.$executeRawUnsafe(`${exists ? 'ALTER' : 'CREATE'} ROLE "${user}" LOGIN PASSWORD '${password}'`),
    prisma.$executeRawUnsafe(`REVOKE ALL ON DATABASE "${database}" FROM PUBLIC`),
    prisma.$executeRawUnsafe(`GRANT CONNECT ON DATABASE "${database}" TO "${user}"`),
    prisma.$executeRawUnsafe(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`),
    prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO "${user}"`),
    prisma.$executeRawUnsafe(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM "${user}"`),
    ...tables
      .filter(({ name }) => !NOT_FOR_THE_APP.includes(name))
      .map(({ name }) => prisma.$executeRawUnsafe(`GRANT ${RIGHTS[name] ?? USUAL} ON "${name}" TO "${user}"`)),
  ])
  console.log(`Database: ${target}`)
  console.log(`${user} is ready. It can use the app's tables, but can't change their structure or the audit log.`)
}

withDatabase(main)
