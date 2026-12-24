import { connect, createServer, Socket, type AddressInfo, type Server } from 'node:net'
import { afterEach, expect, test, vi } from 'vitest'
import { openProxy, readSettings } from '@/lib/cloud-sql'

const cleanUp: (() => void)[] = []
afterEach(() => {
  cleanUp.splice(0).forEach((step) => step())
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** A stand-in for the database. It answers every message, and remembers them. */
async function database(answer: (message: string, connection: number) => string | null) {
  const messages: string[] = []
  let connections = 0
  const server: Server = createServer((socket) => {
    const connection = ++connections
    socket.on('error', () => {})
    socket.on('data', (data) => {
      messages.push(String(data))
      const text = answer(String(data), connection)
      if (text === null) socket.destroy()
      else socket.write(text)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  cleanUp.push(() => server.close())
  return { port: (server.address() as AddressInfo).port, messages }
}

async function proxyTo(dial: () => Socket, retryForMs?: number) {
  const proxy = await openProxy(dial, retryForMs)
  cleanUp.push(proxy.close)
  const client = connect(proxy.port, '127.0.0.1')
  cleanUp.push(() => client.destroy())
  const ask = (message: string) =>
    new Promise<string>((resolve) => {
      client.once('data', (data) => resolve(String(data)))
      client.once('close', () => resolve('closed'))
      client.write(message)
    })
  return { proxy, client, ask }
}

test('passes messages on in both directions', async () => {
  const db = await database((message) => `answer to ${message}`)
  const { ask } = await proxyTo(() => connect(db.port, '127.0.0.1'))
  expect(await ask('hello')).toBe('answer to hello')
  expect(await ask('query')).toBe('answer to query')
  expect(db.messages).toEqual(['hello', 'query'])
})

test('tries again when the database hangs up before its first answer, as with an old certificate', async () => {
  const db = await database((_message, connection) => (connection < 3 ? null : 'welcome'))
  const { ask } = await proxyTo(() => connect(db.port, '127.0.0.1'))
  expect(await ask('hello')).toBe('welcome')
  expect(db.messages).toEqual(['hello', 'hello', 'hello'])
})

test('tries again when no connection can be made', async () => {
  const db = await database(() => 'welcome')
  let tries = 0
  const { ask } = await proxyTo(() => {
    if (++tries === 1) throw new Error('No certificate yet')
    if (tries === 2) return new Socket().destroy(new Error('Refreshing'))
    return connect(db.port, '127.0.0.1')
  })
  expect(await ask('hello')).toBe('welcome')
})

test('never sends anything twice after the first answer', async () => {
  const db = await database((message) => (message === 'write' ? null : 'welcome'))
  const { ask } = await proxyTo(() => connect(db.port, '127.0.0.1'))
  await ask('hello')
  expect(await ask('write')).toBe('closed')
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(db.messages).toEqual(['hello', 'write'])
})

test('gives up after a while, and says why', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { ask } = await proxyTo(() => {
    throw new Error('Not allowed')
  }, 300)
  // An error that Prisma understands, not only a closed connection.
  const answer = await ask('hello')
  expect(answer[0]).toBe('E')
  expect(answer).toContain('The database could not be reached.')
  expect(log).toHaveBeenCalledWith('No connection to Cloud SQL: Not allowed')
})

test('gives up on a database that never answers', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const db = await database(() => '')
  const { ask } = await proxyTo(() => connect(db.port, '127.0.0.1'), 300)
  expect(await ask('hello')).toContain('could not be reached')
})

test('a connection that closes without an error still gives one, so that the connector gets a new certificate', async () => {
  const db = await database((_message, connection) => (connection < 2 ? null : 'welcome'))
  const errors: string[] = []
  const { ask } = await proxyTo(() => {
    const socket = connect(db.port, '127.0.0.1')
    return socket.on('error', (error) => errors.push(error.message))
  })
  expect(await ask('hello')).toBe('welcome')
  expect(errors).toEqual(['The database closed the connection.'])
})

const ok = 'postgresql://ta:secret@localhost/hallpass_ta'

test.each([
  ['any database', '', 'postgresql://ta:secret@db.example:5432/hallpass_ta', null],
  ['Cloud SQL', 'my-school:us-east4:hallpass', ok, null],
  ['Cloud SQL, with the address of another database', 'my-school:us-east4:hallpass', 'postgresql://ta:secret@db.example/hallpass_ta', 'localhost'],
  ['Cloud SQL, with a port', 'my-school:us-east4:hallpass', 'postgresql://ta:secret@localhost:5432/hallpass_ta', 'localhost'],
  ['a wrong connection name', 'hallpass', ok, 'project:region:instance'],
  ['a hidden host', '', `${ok}?host=db.example`, '?host='],
  ['no address', '', '', 'not set'],
  ['a broken address', '', 'postgresql://ta:secret@:x/', 'not a valid URL'],
])('settings: %s', (_name, instance, url, problem) => {
  vi.stubEnv('INSTANCE_CONNECTION_NAME', instance)
  vi.stubEnv('DATABASE_URL', url)
  if (problem === null) {
    expect(readSettings().instance).toBe(instance || null)
    return
  }
  expect(readSettings).toThrow(problem)
  // The password must never end up in a log.
  expect(readSettings).not.toThrow('secret')
})
