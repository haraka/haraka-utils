import fs from 'node:fs'

// fs.WriteStream that fsyncs the file before the fd is closed, for durability.
// Hooks into _destroy so EVERY close path (explicit close(), end(), destroy(),
// autoClose) triggers fsync. Overriding close() alone would miss end()/destroy()
// because Writable's internal destroy lifecycle bypasses public close().
export default class FsyncWriteStream extends fs.WriteStream {
  // declared so the generated types accept (path, options), as fs.createWriteStream does
  /**
   * @param {fs.PathLike} path
   * @param {Parameters<typeof fs.createWriteStream>[1]} [options]
   */
  constructor(path, options) {
    super(path, options)
  }

  /**
   * @param {Error | null} err
   * @param {(err?: Error | null) => void} cb
   */
  _destroy(err, cb) {
    // Writable's _construct serializes open with destroy, so by the time
    // _destroy fires either the fd is set or an open failure has surfaced
    // through `err`. Either way: delegate to super without fsync, or fsync
    // first then delegate.
    if (err || typeof this.fd !== 'number') return super._destroy(err, cb)
    fs.fsync(this.fd, (fsyncErr) => super._destroy(fsyncErr, cb))
  }

  /**
   * Flush pending writes, fsync, and close the fd.
   * @returns {Promise<void>} rejects if the write, fsync or close fails
   * @throws {TypeError} when passed a callback
   */
  close() {
    // a callback would never be called, so fail loudly for callback-style callers
    if (arguments.length)
      throw new TypeError(
        'FsyncWriteStream.close() takes no callback; await it',
      )
    if (this.destroyed) return Promise.resolve()
    /** @type {Promise<void>} */
    const promise = new Promise((resolve, reject) => {
      this.once('close', resolve)
      this.once('error', reject)
    })
    this.end()
    return promise
  }
}
