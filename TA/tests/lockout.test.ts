import { expect, test } from 'vitest'
import { LOCK_STEPS, lockSeconds, MAX_FAILURES } from '@/lib/security/lockout'
import { loginMessage, waitCode } from '@/lib/security/login-message'

test('the first 4 wrong passwords have no wait', () => {
  expect([0, 1, 2, 3, 4].map(lockSeconds)).toEqual([0, 0, 0, 0, 0])
})

test('then the wait doubles from 1 minute up to an hour', () => {
  expect([5, 6, 7, 8, 9, 10, 11, 12, 29].map((n) => lockSeconds(n) / 60)).toEqual([1, 2, 4, 8, 16, 32, 60, 60, 60])
})

test('the list the database uses has one step for every failure', () => {
  expect(LOCK_STEPS).toHaveLength(MAX_FAILURES)
  expect(LOCK_STEPS[0]).toBe(lockSeconds(1))
  expect(LOCK_STEPS[MAX_FAILURES - 1]).toBe(lockSeconds(MAX_FAILURES))
})

test('login messages', () => {
  expect(loginMessage(waitCode(1))).toContain('in 1 minute.')
  expect(loginMessage(waitCode(8))).toContain('in 8 minutes.')
  expect(loginMessage(waitCode(null))).toContain('Ask an admin')
  expect(loginMessage('CredentialsSignin')).toBe('Invalid email or password.')
  expect(loginMessage('<b>anything else</b>')).toBe('Invalid email or password.')
})
