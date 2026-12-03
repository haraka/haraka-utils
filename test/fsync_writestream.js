import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

import FsyncWriteStream from '../lib/fsync_writestream.js'

let tmpDir

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsync-ws-'))
})

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe('FsyncWriteStream', () => {
  it('fs.fsync fires on plain ws.end() / autoClose path (not just close())', async () => {
    const file = path.join(tmpDir, 'end-fsync.txt')
    const ws = new FsyncWriteStream(file)

    const origFsync = fs.fsync
    let fsyncCalls = 0
    fs.fsync = (fd, cb) => {
      fsyncCalls += 1
      return origFsync(fd, cb)
    }
    try {
      await new Promise((resolve, reject) => {
        ws.on('close', resolve)
        ws.on('error', reject)
        ws.write('payload')
        ws.end()
      })
    } finally {
      fs.fsync = origFsync
    }
    assert.equal(fsyncCalls, 1, 'fsync must fire on plain end() path')
    assert.equal(fs.readFileSync(file, 'utf8'), 'payload')
  })

  it('fs.fsync fires on destroy() path', async () => {
    const file = path.join(tmpDir, 'destroy-fsync.txt')
    const ws = new FsyncWriteStream(file)
    await new Promise((resolve, reject) => {
      ws.on('open', resolve)
      ws.on('error', reject)
    })
    await new Promise((resolve, reject) =>
      ws.write('x', (err) => (err ? reject(err) : resolve())),
    )

    const origFsync = fs.fsync
    let fsyncCalls = 0
    fs.fsync = (fd, cb) => {
      fsyncCalls += 1
      return origFsync(fd, cb)
    }
    try {
      await new Promise((resolve, reject) => {
        ws.on('close', resolve)
        ws.on('error', reject)
        ws.destroy()
      })
    } finally {
      fs.fsync = origFsync
    }
    assert.equal(fsyncCalls, 1, 'fsync must fire on destroy() path')
  })

  it('writes bytes and persists them on close', async () => {
    const file = path.join(tmpDir, 'one.txt')
    const ws = new FsyncWriteStream(file)
    await new Promise((resolve, reject) => {
      ws.write('hello\n')
      ws.write('world\n')
      ws.on('close', resolve)
      ws.on('error', reject)
      ws.end()
    })
    assert.equal(fs.readFileSync(file, 'utf8'), 'hello\nworld\n')
  })

  it('emits close exactly once after fsync', async () => {
    const file = path.join(tmpDir, 'two.txt')
    const ws = new FsyncWriteStream(file)
    let closes = 0
    await new Promise((resolve, reject) => {
      ws.on('close', () => {
        closes += 1
        // Give other listeners a chance to fire spuriously
        setImmediate(resolve)
      })
      ws.on('error', reject)
      ws.write('x')
      ws.end()
    })
    assert.equal(closes, 1)
  })

  it('close() resolves when invoked before open completes', async () => {
    const file = path.join(tmpDir, 'three.txt')
    const ws = new FsyncWriteStream(file)
    await ws.close()
    assert.ok(fs.existsSync(file))
  })

  it('concurrent close() calls all settle after the single in-flight fsync', async () => {
    const file = path.join(tmpDir, 'concurrent.txt')
    const ws = new FsyncWriteStream(file)
    ws.write('payload')

    const order = []
    await Promise.all([
      ws.close().then(() => order.push('first')),
      // must not settle on a synthetic 'close' before the real fsync+close
      ws.close().then(() => order.push('second')),
    ])
    assert.deepEqual(order, ['first', 'second'])
    assert.equal(fs.readFileSync(file, 'utf8'), 'payload')
  })

  it('close() returns a promise that resolves on close', async () => {
    const file = path.join(tmpDir, 'promise-ok.txt')
    const ws = new FsyncWriteStream(file)
    ws.write('payload')
    const result = ws.close()
    assert.ok(result instanceof Promise)
    await result
    assert.equal(fs.readFileSync(file, 'utf8'), 'payload')
  })

  it('close() promise rejects when fsync fails', async () => {
    const file = path.join(tmpDir, 'promise-fail.txt')
    const ws = new FsyncWriteStream(file)
    await new Promise((resolve, reject) => {
      ws.on('open', resolve)
      ws.on('error', reject)
    })
    await new Promise((resolve, reject) =>
      ws.write('x', (err) => (err ? reject(err) : resolve())),
    )

    const origFsync = fs.fsync
    fs.fsync = (fd, cb) => cb(new Error('synthetic fsync failure'))
    try {
      await assert.rejects(ws.close(), /synthetic fsync failure/)
    } finally {
      fs.fsync = origFsync
    }
  })

  it('close(cb) throws a TypeError', async () => {
    const file = path.join(tmpDir, 'cb-throws.txt')
    const ws = new FsyncWriteStream(file)
    assert.throws(() => ws.close(() => {}), TypeError)
    await ws.close()
  })

  it('_destroy delegates to super when called with an error (no fsync)', async () => {
    const file = path.join(tmpDir, 'destroy-err.txt')
    const ws = new FsyncWriteStream(file)
    await new Promise((resolve, reject) => {
      ws.on('open', resolve)
      ws.on('error', reject)
    })

    const origFsync = fs.fsync
    let fsyncCalls = 0
    fs.fsync = (fd, cb) => {
      fsyncCalls += 1
      return origFsync(fd, cb)
    }
    try {
      await new Promise((resolve) => {
        ws.on('error', () => resolve())
        ws.destroy(new Error('caller-supplied error'))
      })
    } finally {
      fs.fsync = origFsync
    }
    assert.equal(
      fsyncCalls,
      0,
      'fsync must not run when destroy is given an error',
    )
  })

  it('_destroy on a stream whose open fails resolves via the error path', async () => {
    const ws = new FsyncWriteStream(
      path.join(tmpDir, 'no-such-dir', 'cannot-open'),
    )
    // Don't wait for 'open' — call close before it can resolve. open() will
    // ENOENT, triggering the 'error' branch of the pre-open _destroy wait.
    await assert.rejects(ws.close(), { code: 'ENOENT' })
  })

  it('close() on already-destroyed stream resolves immediately (promise)', async () => {
    const file = path.join(tmpDir, 'reclose.txt')
    const ws = new FsyncWriteStream(file)
    await ws.close()
    // Second close: stream is destroyed; should resolve right away.
    const p = ws.close()
    assert.ok(p instanceof Promise)
    await p
  })

  it('closes the fd even when fsync fails', async () => {
    const file = path.join(tmpDir, 'fsync-fail.txt')
    const ws = new FsyncWriteStream(file)
    await new Promise((resolve, reject) => {
      ws.on('open', resolve)
      ws.on('error', reject)
    })
    await new Promise((resolve, reject) =>
      ws.write('x', (err) => (err ? reject(err) : resolve())),
    )

    const origFsync = fs.fsync
    const origClose = fs.close
    const closedFds = []
    fs.fsync = (fd, cb) => cb(new Error('synthetic fsync failure'))
    fs.close = (fd, cb) => {
      closedFds.push(fd)
      return origClose(fd, cb)
    }
    try {
      await assert.rejects(ws.close(), /synthetic fsync failure/)
      assert.equal(closedFds.length, 1, 'fd was closed despite fsync failure')
    } finally {
      fs.fsync = origFsync
      fs.close = origClose
    }
  })
})
