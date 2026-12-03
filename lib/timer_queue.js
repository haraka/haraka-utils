// Sorted delay-queue. Items fire in due-time order via a polling interval.
// O(n) insert (binary search would tighten it; n stays small in practice).
// O(1) fire at the head.

class TQTimer {
  /**
   * @param {unknown} id
   * @param {number} fire_time epoch ms
   * @param {(() => void) | null} cb
   */
  constructor(id, fire_time, cb) {
    this.id = id
    this.fire_time = fire_time
    this.cb = cb
  }

  /** Stop cb from running; the timer stays queued until it's due. */
  cancel() {
    this.cb = null
  }
}

export default class TimerQueue {
  /**
   * @param {number} [interval] how often to check for due timers, in ms
   * @param {object} [opts]
   * @param {{ debug?: (thisArg: unknown, msg: string) => void }} [opts.logger] used only by drain()
   */
  constructor(interval = 1000, opts = {}) {
    this.name = 'haraka-utils/timer_queue'
    this.logger = opts.logger
    /** @type {TQTimer[]} */
    this.queue = []
    this.interval_timer = setInterval(() => this.fire(), interval)
    this.interval_timer.unref() // allow process to exit
  }

  /**
   * @param {unknown} id for discard()
   * @param {number} ms delay
   * @param {() => void} cb runs once the delay passes
   * @returns {TQTimer}
   */
  add(id, ms, cb) {
    const fire_time = Date.now() + ms
    const timer = new TQTimer(id, fire_time, cb)

    if (
      this.queue.length === 0 ||
      fire_time >= this.queue[this.queue.length - 1].fire_time
    ) {
      this.queue.push(timer)
      return timer
    }

    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].fire_time > fire_time) {
        this.queue.splice(i, 0, timer)
        return timer
      }
    }

    throw new Error('Should never get here')
  }

  /**
   * Cancel and remove the first timer with this id.
   * @param {unknown} id
   * @returns {TQTimer[]} the removed timer
   * @throws {Error} when no timer has this id
   */
  discard(id) {
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].id === id) {
        this.queue[i].cancel()
        return this.queue.splice(i, 1)
      }
    }
    throw new Error(`${id} not found`)
  }

  /** Run the timers that are due. */
  fire() {
    if (this.queue.length === 0) return
    const now = Date.now()
    while (this.queue.length && this.queue[0].fire_time <= now) {
      const to_run = /** @type {TQTimer} */ (this.queue.shift())
      if (to_run.cb) to_run.cb()
    }
  }

  /** @returns {number} */
  length() {
    return this.queue.length
  }

  /** Run every queued timer now, due or not. */
  drain() {
    this.logger?.debug?.(
      this,
      `Draining ${this.queue.length} items from the queue`,
    )
    while (this.queue.length) {
      const to_run = /** @type {TQTimer} */ (this.queue.shift())
      if (to_run.cb) to_run.cb()
    }
  }

  /** Stop the polling interval. */
  shutdown() {
    clearInterval(this.interval_timer)
  }
}
