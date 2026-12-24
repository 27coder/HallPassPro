import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))

import { cleanRoom, cleanText } from '@/lib/sanitize'
import { isDemoLogin, isForbiddenDemoLogin } from '@/lib/security/demo'
import { makeDeviceValue, readDeviceValue } from '@/lib/security/known-device'
import { oneAtATime, TooBusy } from '@/lib/security/one-at-a-time'
import { settingsProblem } from '@/lib/security/settings'

beforeEach(() => vi.stubEnv('NEXTAUTH_SECRET', 'a-secret-that-is-only-for-this-test'))
afterEach(() => vi.unstubAllEnvs())

const person = { id: 'u1', tokenVersion: 1 }

test('a browser is known only for the person who logged in there, and only until their password changes', () => {
  const value = makeDeviceValue(person)
  expect(readDeviceValue(value, person)).toBe(value.split('.')[0])
  expect(readDeviceValue(value, { ...person, id: 'u2' })).toBeNull()
  expect(readDeviceValue(value, { ...person, tokenVersion: 2 })).toBeNull()
  expect(makeDeviceValue(person)).not.toBe(value)
})

test('nobody can make such a cookie without the secret', () => {
  const [device, signature] = makeDeviceValue(person).split('.')
  for (const made of [undefined, '', '.', device, `${device}.`, `x.${signature}`, `${device}.${'A'.repeat(43)}`]) {
    expect(readDeviceValue(made, person), made).toBeNull()
  }
  const value = makeDeviceValue(person)
  vi.stubEnv('NEXTAUTH_SECRET', 'another-secret-that-is-just-as-long')
  expect(readDeviceValue(value, person)).toBeNull()
})

test('passwords are checked one after the other, and too many waiting are refused', async () => {
  const inTurn = oneAtATime(3)
  let running = 0
  let most = 0
  const work = async () => {
    most = Math.max(most, ++running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    running--
  }
  const results = await Promise.allSettled([inTurn(work), inTurn(() => Promise.reject(new Error('x'))), inTurn(work), inTurn(work)])
  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'rejected'])
  expect((results[3] as PromiseRejectedResult).reason).toBeInstanceOf(TooBusy)
  expect(most).toBe(1)
  await expect(inTurn(async () => 'free again')).resolves.toBe('free again')
})

const good = { NEXTAUTH_SECRET: 'x'.repeat(32), NEXTAUTH_URL: 'https://passes.school.org' }
test.each([
  ['good settings', {}, null],
  ['this computer', { NEXTAUTH_URL: 'http://localhost:3002' }, null],
  ['no secret', { NEXTAUTH_SECRET: undefined }, 'NEXTAUTH_SECRET'],
  ['a short secret', { NEXTAUTH_SECRET: 'x'.repeat(31) }, 'NEXTAUTH_SECRET'],
  ['the secret from the example', { NEXTAUTH_SECRET: 'your-secret-key-here-your-secret-key-here' }, 'NEXTAUTH_SECRET'],
  ['no address', { NEXTAUTH_URL: undefined }, 'NEXTAUTH_URL'],
  ['an address without encryption', { NEXTAUTH_URL: 'http://passes.school.org' }, 'https://'],
  ['a lookalike of this computer', { NEXTAUTH_URL: 'http://localhost.evil.example' }, 'https://'],
])('settings at the start: %s', (_name, change, problem) => {
  const found = settingsProblem({ ...good, ...change })
  if (problem === null) expect(found).toBeNull()
  else expect(found).toContain(problem)
})

test('the demo logins only work on a site that says it is a demo', () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('DEMO_MODE', 'false')
  expect(isForbiddenDemoLogin('admin@example.com')).toBe(true)
  expect(isForbiddenDemoLogin('admin@school.org')).toBe(false)
  vi.stubEnv('DEMO_MODE', 'true')
  expect(isForbiddenDemoLogin('admin@example.com')).toBe(false)
  expect(isDemoLogin('admin@example.com')).toBe(true)
})

test('text is saved without invisible characters, and never with half an emoji', () => {
  expect(cleanText(' Ana \u202e\u200b\u0007 Diaz\n\t')).toBe('Ana Diaz')
  expect(cleanText('👩‍🏫 नमस्ते')).toBe('👩‍🏫 नमस्ते')
  expect(cleanText('x'.repeat(4) + '😀', 5)).toBe('xxxx😀')
  expect(cleanText('x'.repeat(4) + '😀😀', 5)).toBe('xxxx😀')
})

test('a room or destination of only signs is empty', () => {
  expect(cleanRoom('! !')).toBe('')
  expect(cleanRoom(' Rm. 1/2 !')).toBe('Rm. 1/2')
})
