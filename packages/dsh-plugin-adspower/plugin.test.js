import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply } from './index.js'

test('wait for a credential and refresh ports without duplicate registrations', async () => {
  delete process.env.ADSPOWER_PORT
  delete process.env.ADSPOWER_RPA_PORT
  let saved, entry, changed
  const ctx = {
    effect() {},
    on(event, fn) {
      assert.equal(event, 'credentials/reference-updated')
      changed = fn
    },
    credentials: { resolve: async () => saved },
    mcpManager: {
      register(name, config) {
        assert.equal(name, 'adspower')
        assert.equal(entry, undefined)
        entry = config
        return () => {
          entry = undefined
        }
      },
    },
  }
  await apply(ctx)
  assert.deepEqual(entry.env, {
    API_KEY: '${credential:ADSPOWER_API_KEY}',
    PORT: '50325',
    RPA_PORT: '20409',
  })
  process.env.ADSPOWER_PORT = '50326'
  await changed('ADSPOWER_DSH_PORTS')
  assert.equal(entry.env.PORT, '50326')
  saved = { value: '50327,20410' }
  await changed('ADSPOWER_DSH_PORTS')
  assert.equal(entry.env.PORT, '50327')
  assert.equal(entry.env.RPA_PORT, '20410')
  saved = { value: '70000,20410' }
  await assert.rejects(changed('ADSPOWER_DSH_PORTS'))
  assert.equal(entry.env.PORT, '50327')
})
