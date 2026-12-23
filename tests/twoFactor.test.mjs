import assert from 'node:assert/strict'
import test from 'node:test'

import totp from '../server/services/totp.cjs'

const { checkTwoFactor, currentCode, generateSecret, grantTwoFactor, twoFactorFreshUntil } = totp

test('a hub unlocked with a code needs none until it ends, anyone else does', () => {
  Object.assign(process.env, { ADMIN_2FA: 'on', ADMIN_2FA_SECRET: generateSecret(), ADMIN_2FA_GRACE_MINUTES: '10' })
  const end = Date.now() + 12 * 3_600_000
  grantTwoFactor('hub:one', end)
  assert.equal(twoFactorFreshUntil(['hub:one']), end)
  assert.equal(checkTwoFactor('', 'hub-env', ['hub:one']), true)
  assert.equal(checkTwoFactor('', 'hub-env', ['hub:two', null]), false)
  // Over: asked again.
  grantTwoFactor('hub:old', Date.now() - 1)
  assert.equal(checkTwoFactor('', 'hub-env', ['hub:old']), false)
})

test('0 minutes always asks, in the hub too', () => {
  process.env.ADMIN_2FA_GRACE_MINUTES = '0'
  grantTwoFactor('hub:three', Date.now() + 3_600_000)
  assert.equal(checkTwoFactor('', 'hub-env', ['hub:three']), false)
  assert.equal(checkTwoFactor(currentCode(process.env.ADMIN_2FA_SECRET).code, 'hub-env', ['hub:three']), true)
})
