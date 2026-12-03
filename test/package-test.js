import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { describe, it } from 'node:test'

const require = createRequire(import.meta.url)

describe('package entry', () => {
  it('import() exposes the API', async () => {
    const utils = await import('@haraka/utils')
    assert.equal(utils.base64('hi'), 'aGk=')
    assert.equal(typeof utils.TimerQueue, 'function')
    assert.equal(typeof utils.FsyncWriteStream, 'function')
    assert.deepEqual(utils.rfc1869.parse('rcpt', 'TO:<a@example.com>'), [
      '<a@example.com>',
    ])
  })

  it('require() returns the same module', async () => {
    const utils = require('@haraka/utils')
    const esm = await import('@haraka/utils')
    assert.equal(utils.uuid, esm.uuid)
    assert.equal(utils.TimerQueue, esm.TimerQueue)
  })

  it('rejects deep imports', async () => {
    await assert.rejects(import('@haraka/utils/lib/timer_queue.js'), {
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    })
    assert.throws(() => require('@haraka/utils/lib/timer_queue.js'), {
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    })
  })
})
