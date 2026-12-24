import bcrypt from 'bcryptjs'
import { expect, test } from 'vitest'
import { checkPassword, hashPassword, needsNewHash, oneTimePassword, passwordProblem } from '@/lib/security/passwords'

const teacher = { role: 'teacher', name: 'Ms. Rivera', email: 'j.rivera@example.com' }
const student = { role: 'student', name: 'Alex Morgan', email: 'alexm@example.com' }

test.each([
  'maple tractor violin',
  'correct horse battery staple',
  'kX9-fT2_wQ7mBz4R',
  'I love my 3 cats & tea',
])('staff may use "%s"', (password) => {
  expect(passwordProblem(password, teacher)).toBeNull()
})

test.each([
  ['short one', /at least 15/],
  ['password12345678', /too easy/],
  ['Summer2026!!!!!!', /too easy/],
  ['qwertyuiopasdfgh', /too easy/],
  ['abcdefghijklmnopqrs', /too easy/],
  ['111111111111111111', /too easy/],
  ['rivera rivera rivera', /too easy/],
  ['maple tractor violin '.repeat(4), /too long/],
  // Fewer than 72 characters, but more than 72 bytes.
  ['é'.repeat(20) + ' maple tractor violin cloud harbor', /too long/],
])('staff may not use "%s"', (password, reason) => {
  expect(passwordProblem(password, teacher)).toMatch(reason)
})

test('students may use a shorter password, but not an easy one', () => {
  expect(passwordProblem('violet42tr', student)).toBeNull()
  expect(passwordProblem('jT4!xq9', student)).toMatch(/at least 8/)
  expect(passwordProblem('alex2026', student)).toMatch(/too easy/)
  for (const common of ['iloveyou1', 'starwars', 'Starwars1!', 'liverpool', 'jennifer', 'blink182']) {
    expect(passwordProblem(common, student), common).toMatch(/too easy/)
  }
})

test('only the right password matches, and never when there is no such user', async () => {
  const hash = await hashPassword('maple tractor violin')
  expect(await checkPassword('maple tractor violin', hash)).toBe(true)
  expect(await checkPassword('maple tractor violet', hash)).toBe(false)
  expect(await checkPassword('maple tractor violin', null)).toBe(false)
  expect(needsNewHash(hash)).toBe(false)
  expect(needsNewHash(bcrypt.hashSync('x', 10))).toBe(true)
})

test('a one-time password works, is never the same twice, and gets a slow hash at the first login', async () => {
  const [one, two] = await Promise.all([oneTimePassword(), oneTimePassword()])
  expect(one.password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
  expect(one.password).not.toBe(two.password)
  expect(await checkPassword(one.password, one.hash)).toBe(true)
  expect(await checkPassword(two.password, one.hash)).toBe(false)
  expect(needsNewHash(one.hash)).toBe(true)
})
