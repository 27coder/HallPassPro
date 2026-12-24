const net = require('node:net')
const { setTimeout: sleep } = require('node:timers/promises')

// Reaches a Cloud SQL database, the PostgreSQL inside a Firebase project. That database accepts no
// direct connections. Google's connector opens an encrypted one, and only for an account that the
// project's owner has allowed. Prisma can't use the connector itself, so it connects to a small
// server on this computer, which passes everything on.
//
// Both the app (instrumentation.ts) and the scripts use this, so it's plain JavaScript.
// Without INSTANCE_CONNECTION_NAME it does nothing, and Prisma uses DATABASE_URL as it is.

const RETRY_FOR_MS = 10_000 // Prisma waits this long for a connection.
const RETRY_EVERY_MS = 250

// The smallest Cloud SQL database allows 25 connections in total. See docs/deploy.md.
const URL_DEFAULTS = { connection_limit: '4', connect_timeout: '10' }

/**
 * DATABASE_URL, checked. Its host must be localhost when INSTANCE_CONNECTION_NAME is set, so that an
 * address of some other database can never be mistaken for this one.
 * @returns {{ url: URL, instance: string | null }}
 */
function readSettings() {
  const instance = process.env.INSTANCE_CONNECTION_NAME || null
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
  if (instance && !/^[^\s/@]+:[a-z0-9-]+:[a-z0-9-]+$/.test(instance)) {
    throw new Error('INSTANCE_CONNECTION_NAME must look like project:region:instance.')
  }
  if (instance && url.host !== 'localhost') {
    throw new Error('DATABASE_URL must have the host localhost, without a port, when INSTANCE_CONNECTION_NAME is set.')
  }
  return { url, instance }
}

/**
 * Sends the first message to the database and waits for the first answer.
 * @param {import('node:stream').Duplex} remote
 * @param {Buffer} hello
 * @returns {Promise<Buffer>}
 */
function greet(remote, hello) {
  return new Promise((resolve, reject) => {
    const done = () => {
      remote.off('data', onData)
      remote.off('error', onError)
      remote.off('close', onClose)
    }
    /** @param {Buffer} answer */
    const onData = (answer) => {
      remote.pause()
      done()
      resolve(answer)
    }
    /** @param {Error} error */
    const onError = (error) => {
      done()
      reject(error)
    }
    // The connector only gets a new certificate after an error, so make this one.
    const onClose = () => remote.emit('error', new Error('The database closed the connection.'))
    remote.on('data', onData)
    remote.on('error', onError)
    remote.on('close', onClose)
    remote.write(hello)
  })
}

/**
 * An error the way PostgreSQL sends it. If the connection only closed, Prisma would report a
 * dropped connection, and lib/db.ts would try again for minutes.
 * @param {string} message
 */
function postgresError(message) {
  const fields = Buffer.from(`SFATAL\0VFATAL\0C08006\0M${message}\0\0`)
  const header = Buffer.alloc(5)
  header.write('E')
  header.writeInt32BE(fields.length + 4, 1)
  return Buffer.concat([header, fields])
}

/**
 * A server on this computer that passes every connection on to a new one from `dial`.
 *
 * After a quiet time the connector's certificate can be too old. The first try then fails, and the
 * connector gets a new one. So this tries again, but only until the database has answered: up to
 * then it has only been told who is connecting, and nothing can be done twice.
 * @param {() => import('node:stream').Duplex} dial
 * @param {number} [retryForMs]
 * @returns {Promise<{ port: number, close: () => void }>}
 */
async function openProxy(dial, retryForMs = RETRY_FOR_MS) {
  /** @type {Set<import('node:stream').Duplex>} */
  const open = new Set()

  /** @param {net.Socket} client @param {Buffer} hello */
  async function pass(client, hello) {
    const giveUp = Date.now() + retryForMs
    for (;;) {
      let remote
      try {
        remote = dial()
        // Without a listener, a late error would stop the whole app.
        remote.on('error', () => {})
        open.add(remote)
        const answer = await Promise.race([
          greet(remote, hello),
          sleep(Math.max(0, giveUp - Date.now()), undefined, { ref: false }).then(() => {
            throw new Error('The database did not answer in time.')
          }),
        ])
        if (client.destroyed) {
          remote.destroy()
          open.delete(remote)
          return
        }
        const other = remote
        other.on('close', () => {
          open.delete(other)
          client.end() // After what is still on its way, such as "wrong password".
        })
        client.on('close', () => other.destroy())
        client.write(answer)
        client.pipe(other)
        other.pipe(client)
        return
      } catch (error) {
        remote?.destroy()
        if (remote) open.delete(remote)
        if (client.destroyed) return
        if (Date.now() + RETRY_EVERY_MS >= giveUp) {
          console.error(`No connection to Cloud SQL: ${error instanceof Error ? error.message : error}`)
          client.end(postgresError('The database could not be reached.'))
          return
        }
        await sleep(RETRY_EVERY_MS)
      }
    }
  }

  const server = net.createServer((client) => {
    open.add(client)
    client.on('error', () => {})
    client.on('close', () => open.delete(client))
    client.once('data', (hello) => {
      client.pause()
      void pass(client, hello)
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    // Only this computer can connect, on any free port.
    server.listen(0, '127.0.0.1', () => resolve(undefined))
  })

  return {
    port: /** @type {net.AddressInfo} */ (server.address()).port,
    close() {
      server.close()
      for (const socket of open) socket.destroy()
    },
  }
}

async function start() {
  if (!process.env.INSTANCE_CONNECTION_NAME) return () => {}
  const { url, instance } = readSettings()

  const { Connector } = require('@google-cloud/cloud-sql-connector')
  const connector = new Connector()
  let stream
  try {
    ;({ stream } = await connector.getOptions({ instanceConnectionName: instance ?? undefined }))
  } catch (error) {
    connector.close()
    throw new Error(`Cloud SQL ${instance} can't be used: ${error instanceof Error ? error.message : error}`)
  }
  const proxy = await openProxy(stream)

  url.host = `127.0.0.1:${proxy.port}`
  // It never leaves this computer unencrypted: the connector encrypts everything after this.
  url.searchParams.set('sslmode', 'disable')
  for (const [name, value] of Object.entries(URL_DEFAULTS)) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, value)
  }
  process.env.DATABASE_URL = url.href

  return () => {
    proxy.close()
    connector.close()
  }
}

const running = /** @type {{ cloudSql?: Promise<() => void> }} */ (globalThis)

/**
 * Call this once, before the first query. It points DATABASE_URL at the local server.
 * @returns {Promise<() => void>} closes everything, for scripts
 */
function connectCloudSql() {
  running.cloudSql ??= start()
  return running.cloudSql
}

/**
 * For the app. With wrong settings, Next.js would keep running and answer nothing. Stopping tells
 * the hosting that this version doesn't work, so that it keeps the one before.
 */
async function connectCloudSqlOrStop() {
  try {
    await connectCloudSql()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}

module.exports = { connectCloudSql, connectCloudSqlOrStop, openProxy, readSettings }
