import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { z } from 'zod'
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
      expect(part, file).toMatch(/await require(Password)?Write\(req\b/)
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

test('ids in the address', () => {
  expect(['cmxyvf4ey000rpzqf4fk1n8r2', 'ta-pass-1'].every(isId)).toBe(true)
  expect(['', 'abc', 'a\0bcd', '../..', 'a'.repeat(65)].some(isId)).toBe(false)
})

test('the policy is only relaxed in development', () => {
  expect(contentSecurityPolicy('abc', false)).not.toContain('unsafe')
  expect(contentSecurityPolicy('abc', true)).toContain("'unsafe-eval'")
  expect(contentSecurityPolicy('abc', false)).toContain("'nonce-abc'")
})
