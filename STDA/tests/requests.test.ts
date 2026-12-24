import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { z } from 'zod'
import { clientIp } from '@/lib/security/client-ip'
import { contentSecurityPolicy } from '@/lib/security/headers'
import { isCrossSite } from '@/lib/security/cross-site'
import { futureDate, id, isId, readJson, text } from '@/lib/security/input'

test.each([
  ['not a browser', {}, false],
  ['same site, new browser', { 'sec-fetch-site': 'same-origin' }, false],
  ['same site, old browser', { origin: 'https://app.example' }, false],
  ['another website', { 'sec-fetch-site': 'cross-site' }, true],
  ['another subdomain', { 'sec-fetch-site': 'same-site' }, true],
  ['another website, old browser', { origin: 'https://evil.example' }, true],
  ['a lookalike address', { origin: 'https://app.example.evil.example' }, true],
  ['a hidden origin', { origin: 'null' }, true],
  ['a new browser is believed over Origin', { 'sec-fetch-site': 'cross-site', origin: 'https://app.example' }, true],
])('cross-site check: %s', (_name, headers, expected) => {
  expect(isCrossSite(new Headers({ host: 'app.example', ...(headers as Record<string, string>) }))).toBe(expected)
})

afterEach(() => vi.unstubAllEnvs())

test('cross-site check: behind a proxy, the public address of the app counts', () => {
  vi.stubEnv('NEXTAUTH_URL', 'https://app.example')
  const from = (origin: string) => isCrossSite(new Headers({ host: 'internal.example', origin }))
  expect(from('https://app.example')).toBe(false)
  expect(from('https://evil.example')).toBe(true)
})

test("the visitor's address only comes from the header that the hosting sets", () => {
  const headers = { 'x-real': ' 203.0.113.9 ', 'x-forwarded-for': '198.51.100.1' }
  vi.stubEnv('CLIENT_IP_HEADER', '')
  expect(clientIp(headers)).toBeNull()
  vi.stubEnv('CLIENT_IP_HEADER', 'X-Real')
  expect(clientIp(headers)).toBe('203.0.113.9')
  expect(clientIp({ 'x-real': 'not an address' })).toBeNull()
  expect(clientIp({ 'x-real': '::ffff:203.0.113.9' })).toBe('203.0.113.9')
  // One home can use any address in its block.
  expect(clientIp({ 'x-real': '2001:db8:1:2:aaaa::1' })).toBe('2001:db8:1:2')
  expect(clientIp({ 'x-real': '2001:0DB8:1:2:ffff:1:2:3' })).toBe('2001:db8:1:2')
  expect(clientIp({ 'x-real': '2001:db8::5' })).toBe('2001:db8:0:0')
  expect(clientIp({ 'x-forwarded-for': '198.51.100.1' })).toBeNull()
  expect(clientIp(undefined)).toBeNull()
})

test('every API route that changes something uses the cross-site check', () => {
  const api = join(__dirname, '../app/api')
  const routes = readdirSync(api, { recursive: true, encoding: 'utf8' }).filter(
    // next-auth has its own check.
    (file) => file.endsWith('route.ts') && !file.startsWith('auth')
  )
  let checked = 0
  for (const file of routes) {
    for (const part of readFileSync(join(api, file), 'utf8').split(/^export /m)) {
      if (!/^(async function|const) (POST|PUT|PATCH|DELETE)\b/.test(part)) continue
      expect(part, file).toMatch(/await require(Password)?Write(WithBody)?\(req\b/)
      // Only that one looks the user up again after the body has arrived. A new password has its own check.
      if (file !== join('account', 'password', 'route.ts')) expect(part, file).not.toContain('readJson')
      checked++
    }
  }
  expect(checked).toBeGreaterThan(4)
})

test('every API route that only reads checks who is asking', () => {
  const api = join(__dirname, '../app/api')
  for (const file of readdirSync(api, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('route.ts') || file.startsWith('auth')) continue
    for (const part of readFileSync(join(api, file), 'utf8').split(/^export /m)) {
      if (/^(async function|const) GET\b/.test(part)) expect(part, file).toMatch(/await require(User|Role)\(/)
    }
  }
})

const Body = z.object({ studentId: id('Please select a student'), reason: text('Reason').nullish(), until: futureDate('End') })
const send = (body: string, type = 'application/json') =>
  readJson(new Request('https://app.example', { method: 'POST', body, headers: { 'content-type': type } }), Body)

test('good input is accepted', async () => {
  const { data } = await send('{"studentId":"abcd","until":"2999-01-01T00:00:00.000Z"}')
  expect(data).toEqual({ studentId: 'abcd', until: new Date('2999-01-01T00:00:00.000Z') })
  expect((await send('{"studentId":"abcd","until":""}')).data?.until).toBeNull()
})

test.each([
  '',
  'null',
  '[]',
  '{',
  '{}',
  '{"studentId":{"not":""}}',
  '{"studentId":"a b"}',
  '{"studentId":"abcd","reason":5}',
  '{"studentId":"abcd","reason":"a\\u0000b"}',
  '{"studentId":"abcd","reason":"\\ud800"}',
  '{"studentId":"abcd","until":"soon"}',
  '{"studentId":"abcd","until":"2020-01-01T00:00:00Z"}',
])('bad input gives a 400: %s', async (body) => {
  const { error } = await send(body)
  expect(error?.status).toBe(400)
  expect((await error?.json()).error).toEqual(expect.any(String))
})

test('anything but JSON is refused', async () => {
  expect((await send('studentId=abcd', 'text/plain')).error?.status).toBe(415)
})

test('a request that is too big is refused, also when it does not say how big it is', async () => {
  const big = JSON.stringify({ studentId: 'abcd', reason: 'x'.repeat(70_000) })
  expect((await send(big)).error?.status).toBe(413)
  const unknown = new Request('https://app.example', {
    method: 'POST',
    body: new Blob([big]).stream(),
    headers: { 'content-type': 'application/json' },
    duplex: 'half',
  } as RequestInit)
  expect(unknown.headers.get('content-length')).toBeNull()
  expect((await readJson(unknown, Body)).error?.status).toBe(413)
})

test('ids in the address', () => {
  expect(['cmxyvf4ey000rpzqf4fk1n8r2', 'ta-pass-1'].every(isId)).toBe(true)
  expect(['', 'abc', 'a\0bcd', '../..', 'a'.repeat(65)].some(isId)).toBe(false)
})

test('the policy is only relaxed in development', () => {
  expect(contentSecurityPolicy('abc', false)).not.toContain('unsafe')
  expect(contentSecurityPolicy('abc', true)).toContain("'unsafe-eval'")
  expect(contentSecurityPolicy('abc', false)).toContain("'nonce-abc'")
})
