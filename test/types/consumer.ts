import * as utils from '@haraka/utils'
import { FsyncWriteStream, TimerQueue, rfc1869, sanitize } from '@haraka/utils'

const id: string = utils.uuid()
const flags: Record<string, true> = utils.to_object('a,b')
const nums: number[] = utils.uniq([1, 1, 2])
const clean: string = sanitize('a\r\nb', { replacement: ' ', keepTab: true })
const pvalue: string = utils.auth_results_value('user@example.com')
const parts: string[] = rfc1869.parse(
  'mail',
  'FROM:<a@example.com> SIZE=10',
  true,
)
const version: string = utils.getVersion('.')
const sizes: Array<string | 0> = [
  utils.prettySize(2048),
  utils.prettySize(null),
  utils.prettySize(),
]
const regexes: string[] = utils.valid_regexes(['^a'])
const secs: string[] = [utils.elapsed(Date.now()), utils.elapsed(new Date(), 1)]

const tq = new TimerQueue(1000, { logger: { debug: () => {} } })
const timer = tq.add('id', 10, () => {})
timer.cancel()
// @ts-expect-error cb is null once cancelled
timer.cb()
tq.shutdown()

const ws = new FsyncWriteStream('/dev/null')
const closed: Promise<void> = ws.close()

// @ts-expect-error close takes no callback
ws.close(() => {})
// @ts-expect-error rfc1869.parse takes 'mail' or 'rcpt'
rfc1869.parse('data', 'x')
// @ts-expect-error to_object takes a string or an array
utils.to_object(42)

export type Unused = [
  typeof id,
  typeof flags,
  typeof nums,
  typeof clean,
  typeof pvalue,
  typeof parts,
  typeof version,
  typeof closed,
  typeof sizes,
  typeof regexes,
  typeof secs,
]
