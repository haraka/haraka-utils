import child from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { domainToASCII } from 'node:url'

export * as rfc1869 from './lib/rfc1869.js'
export { default as FsyncWriteStream } from './lib/fsync_writestream.js'
export { default as TimerQueue } from './lib/timer_queue.js'

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** @returns {string} an upper-case random UUID */
export const uuid = () => crypto.randomUUID().toUpperCase()

/**
 * @param {unknown} item
 * @param {unknown} array
 * @returns {boolean} false when array isn't an array
 */
export function in_array(item, array) {
  if (!array) return false
  if (!Array.isArray(array)) return false
  return array.includes(item)
}

/**
 * Turn a list into an object with each item as a key set to true.
 * @param {string | Array<string | undefined>} array a string is split on whitespace, commas and semicolons
 * @returns {Record<string, true>}
 * @throws {TypeError} when array is neither a string nor an array
 */
export function to_object(array) {
  if (typeof array === 'string') {
    array = array.split(/[\s,;]+/)
  }
  if (!Array.isArray(array)) {
    throw new TypeError('arguments to to_object must be a string or array')
  }
  /** @type {Record<string, true>} */
  const rv = {}
  for (let i = 0; i < array.length; i++) {
    if (array[i] === undefined) {
      continue
    }
    rv[array[i]] = true
  }
  return rv
}

/**
 * @param {object} obj
 * @returns {string[]}
 */
export function sort_keys(obj) {
  return Object.keys(obj).sort()
}

/**
 * @template T
 * @param {Iterable<T>} arr
 * @returns {T[]} the items in first-seen order, without duplicates
 */
export function uniq(arr) {
  const out = []
  for (const i of arr) {
    if (out.includes(i)) continue
    out.push(i)
  }
  return out
}

/**
 * Copy the own enumerable properties of each source onto target, skipping
 * keys that would pollute a prototype.
 * @param {Record<string, any>} target
 * @param {...(Record<string, any> | null | undefined)} sources
 * @returns {Record<string, any>} target
 */
export function extend(target, ...sources) {
  for (const source of sources) {
    if (!source) continue
    for (const [key, val] of Object.entries(source)) {
      if (UNSAFE_KEYS.has(key)) continue
      target[key] = val
    }
  }
  return target
}

/**
 * @param {Date} d
 * @returns {string} UTC, to the second: 2026-12-03T16:38:39Z
 */
export function ISODate(d) {
  /** @param {number} n */
  function pad(n) {
    return n < 10 ? `0${n}` : n
  }
  return `${d.getUTCFullYear()}-\
${pad(d.getUTCMonth() + 1)}-\
${pad(d.getUTCDate())}T\
${pad(d.getUTCHours())}:\
${pad(d.getUTCMinutes())}:\
${pad(d.getUTCSeconds())}Z`
}

const _daynames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const _monnames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/**
 * @param {number | string} num
 * @param {number} n width
 * @param {string} [p] fill; default '0'
 * @returns {string}
 */
export function pad(num, n, p) {
  return num.toString().padStart(n, p || '0')
}

/**
 * @param {Date} d
 * @returns {string} an RFC 2822 date in local time: Thu, 03 Dec 2026 08:38:39 -0800
 */
export function date_to_str(d) {
  // https://www.rfc-editor.org/rfc/rfc2822#section-3.3
  return `${_daynames[d.getDay()]}, ${pad(d.getDate(), 2)} \
${_monnames[d.getMonth()]} ${d.getFullYear()} \
${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:\
${pad(d.getSeconds(), 2)} \
${d.toString().match(/\sGMT([+-]\d+)/)[1]}`
}

/**
 * @param {string} min a version, such as '24.1'
 * @param {string} [cur] defaults to the running Node version
 * @returns {boolean} whether cur is at least min
 */
export function node_min(min, cur) {
  const wants = min.split('.')
  const has = (cur || process.version.substring(1)).split('.')

  for (let i = 0; i <= 3; i++) {
    // note use of unary + for fast type conversion to num
    if (+has[i] > +wants[i]) return true
    if (+has[i] < +wants[i]) return false
  }

  // they're identical
  return true
}

export const existsSync = fs.existsSync

/**
 * @param {Uint8Array} buf
 * @param {number} [maxlength] stop searching at this index
 * @returns {number} index of the first LF, or -1
 */
export function indexOfLF(buf, maxlength) {
  for (let i = 0; i < buf.length; i++) {
    if (maxlength && i === maxlength) break
    if (buf[i] === 0x0a) return i
  }
  return -1
}

/**
 * @param {number | null} [size] bytes
 * @returns {string | 0} such as '1.5KiB'; 0 for a zero or missing size
 */
export function prettySize(size) {
  if (size === 0 || !size) return 0
  const i = Math.floor(Math.log(size) / Math.log(1024))
  // https://wikipedia.org/wiki/Binary_prefix units with 1024 base
  // should use binary prefix
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  return `${(size / Math.pow(1024, i)).toFixed(2) * 1}${units[i]}`
}

/**
 * @param {string[]} list regex sources
 * @param {string} [file] where list came from, for the error log
 * @returns {string[]} the sources that compile; the rest are logged
 */
export function valid_regexes(list, file) {
  const valid = []
  for (let i = 0; i < list.length; i++) {
    try {
      new RegExp(list[i])
    } catch {
      console.error(`invalid regex in ${file}, ${list[i]}`)
      continue
    }
    valid.push(list[i])
  }
  return valid
}

/**
 * @param {string} text
 * @returns {string} text with regex metacharacters escaped
 */
export function regexp_escape(text) {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')
}

// eslint-disable-next-line no-control-regex
const CONTROLS_RE = /[\x00-\x1f\x7f-\x9f]/g
// eslint-disable-next-line no-control-regex
const CONTROLS_BUT_TAB_RE = /[\x00-\x08\x0a-\x1f\x7f-\x9f]/g

/**
 * Neutralize C0 controls, DEL and C1 controls so attacker-controlled input
 * can't inject CRLF, NUL, or escape sequences (U+009B is a terminal's CSI)
 * into SMTP replies, syslog records (RFC 5424), or log lines.
 * @param {unknown} str null and undefined become ''
 * @param {object} [opts]
 * @param {string} [opts.replacement] defaults to removal; pass ' ' or '?' to keep the surrounding text legible
 * @param {boolean} [opts.keepTab] preserve HT (\x09), which RFC 5424 permits in syslog message text
 * @returns {string}
 */
export function sanitize(str, { replacement = '', keepTab = false } = {}) {
  return String(str ?? '').replace(
    keepTab ? CONTROLS_BUT_TAB_RE : CONTROLS_RE,
    replacement,
  )
}

const MIME_TSPECIALS = new Set('()<>@,;:\\"/[]?=')
const ATEXT_SYMBOLS = new Set("!#$%&'*+-/=?^_`{|}~")

/** @param {string} c */
const is_ascii_alnum = (c) =>
  (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')

/**
 * RFC 2045 §5.1
 * @param {string} str
 */
function is_mime_token(str) {
  if (!str) return false
  for (const c of str) {
    const code = /** @type {number} */ (c.codePointAt(0))
    if (code <= 0x20 || code >= 0x7f || MIME_TSPECIALS.has(c)) return false
  }
  return true
}

/** @param {string} c */
const is_non_ascii = (c) => /** @type {number} */ (c.codePointAt(0)) > 0x7f

/**
 * RFC 5322 §3.2.3, with RFC 6531 UTF-8 atext
 * @param {string} c
 */
const is_atext = (c) =>
  is_ascii_alnum(c) || ATEXT_SYMBOLS.has(c) || is_non_ascii(c)

/** @param {string} str */
const is_dot_atom = (str) =>
  str.split('.').every((atom) => atom !== '' && [...atom].every(is_atext))

/**
 * RFC 5322 §3.2.4
 * @param {string} str
 */
function is_quoted_string(str) {
  if (str.length < 2 || !str.startsWith('"') || !str.endsWith('"')) return false
  const last = str.length - 1
  for (let i = 1; i < last; i++) {
    if (str[i] === '"') return false
    if (str[i] === '\\' && ++i === last) return false
  }
  return true
}

/** @param {string} c */
const is_ldh = (c) => is_ascii_alnum(c) || c === '-'

/**
 * RFC 5321 §4.1.2 sub-domain
 * @param {string} label
 */
function is_sub_domain(label) {
  if (label === '' || label.length > 63) return false
  if (label.startsWith('-') || label.endsWith('-')) return false
  return [...label].every(is_ldh)
}

// RFC 8601 §1.5.2 admits U-labels. domainToASCII is the WHATWG host parser:
// it stops at URL delimiters ('/', '?', '#', '\') and skips the IDNA hyphen
// checks, so the label's own ASCII must be LDH before it is converted.
/** @param {string} label */
function is_domain_label(label) {
  const chars = [...label]
  if (!chars.some(is_non_ascii)) return is_sub_domain(label)
  if (!chars.every((c) => is_ldh(c) || is_non_ascii(c))) return false
  if (label.startsWith('-') || label.endsWith('-')) return false
  return is_sub_domain(domainToASCII(label))
}

/**
 * RFC 6376 §3.5 requires at least two labels
 * @param {string} str
 */
function is_domain_name(str) {
  const labels = str.split('.')
  return labels.length > 1 && labels.every(is_domain_label)
}

/** @param {string} str */
const quote = (str) =>
  `"${str.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`

/**
 * Format str as an RFC 8601 §2.2 Authentication-Results pvalue. An email
 * identity MUST be [local-part] "@" domain-name; anything else is a MIME token
 * or a quoted-string. Quoting keeps ';' and whitespace in attacker-controlled
 * input from starting a forged resinfo clause.
 * @param {unknown} str
 * @returns {string}
 */
export function auth_results_value(str) {
  const clean = sanitize(str)
  if (is_mime_token(clean)) return clean

  const at = clean.lastIndexOf('@')
  const domain = clean.slice(at + 1)
  if (!is_domain_name(domain)) return quote(clean)
  if (at === -1) return clean

  const local = clean.slice(0, at)
  if (local === '' || is_dot_atom(local) || is_quoted_string(local))
    return clean
  return `${quote(local)}@${domain}`
}

/**
 * @param {string} str
 * @returns {string} base64 of str's UTF-8 bytes
 */
export function base64(str) {
  return Buffer.from(str, 'UTF-8').toString('base64')
}

/**
 * @param {string} str base64
 * @returns {string} the decoded bytes as UTF-8
 */
export function unbase64(str) {
  return Buffer.from(str, 'base64').toString('UTF-8')
}

/**
 * SMTP AUTH CRAM-MD5 response (RFC 2195).
 * @param {string} username
 * @param {string} password
 * @param {string} challenge base64, as the server sends it
 * @returns {string} base64
 */
export function cram_md5_response(username, password, challenge) {
  const decoded = unbase64(challenge)
  const digest = crypto
    .createHmac('md5', password)
    .update(decoded)
    .digest('hex')
  return base64(`${username} ${digest}`)
}

/**
 * Fisher-Yates shuffle, in place: http://bost.ocks.org/mike/shuffle/
 * @template T
 * @param {T[]} array
 * @returns {T[]} array
 */
export function shuffle(array) {
  let m = array.length
  let t
  let i

  // While there remain elements to shuffle…
  while (m) {
    // Pick a remaining element…
    i = Math.floor(Math.random() * m--)

    // And swap it with the current element.
    t = array[m]
    array[m] = array[i]
    array[i] = t
  }

  return array
}

/**
 * @param {number | Date} start epoch ms or a Date
 * @param {number | string} [decimal_places] default: 0 above 5s, 1 above 2s, else 2
 * @returns {string} seconds since start
 */
export function elapsed(start, decimal_places) {
  const diff = (Date.now() - start) / 1000 // in seconds

  if (decimal_places === undefined) {
    decimal_places = diff > 5 ? 0 : diff > 2 ? 1 : 2
  } else {
    decimal_places = parseInt(String(decimal_places))
    if (isNaN(decimal_places)) {
      decimal_places = 2
    }
  }
  return diff.toFixed(decimal_places)
}

/**
 * @param {string} str a glob with * and ?
 * @returns {string} a regex source anchored at the end
 */
export function wildcard_to_regexp(str) {
  return `${str
    .replace(/[-[\]/{}()*+?.,\\^$|#\s]/g, '\\$&')
    .replaceAll('\\*', '.*')
    .replaceAll('\\?', '.')}$`
}

export const line_regexp = /^([^\n]*\n)/

/**
 * Copy a directory tree, skipping dotfiles and symlinks. Existing files are kept.
 * @param {string} srcPath
 * @param {string} dstPath
 */
export function copyDir(srcPath, dstPath) {
  mkDir(dstPath)

  for (const file of fs.readdirSync(srcPath)) {
    // Ignore ".*"
    if (/^\./.test(file)) continue

    const srcFile = path.join(srcPath, file)
    const dstFile = path.join(dstPath, file)

    // lstatSync does NOT follow symlinks; copyDir refuses to traverse them
    // to prevent escaping the source root via attacker-controlled symlinks.
    const srcStat = fs.lstatSync(srcFile)

    if (srcStat.isSymbolicLink()) {
      warningMsg(`skipping symlink '${srcFile}'`)
      continue
    }
    if (srcStat.isDirectory()) {
      copyDir(srcFile, dstFile)
    } else if (srcStat.isFile()) {
      copyFile(srcFile, dstFile)
    }
  }
}

/**
 * Copy a file, creating parent directories. An existing file is kept.
 * @param {string} srcFile
 * @param {string} dstFile
 * @throws {Error} when dstFile exists and isn't a file
 */
export function copyFile(srcFile, dstFile) {
  if (fs.existsSync(dstFile)) {
    if (fs.lstatSync(dstFile).isFile()) {
      warningMsg(`EEXIST, File exists '${dstFile}'`)
      return
    }
    throw new Error(`EEXIST but not a file: '${dstFile}'`)
  }
  mkDir(path.dirname(dstFile))
  fs.writeFileSync(dstFile, fs.readFileSync(srcFile))
  createMsg(dstFile)
}

/**
 * Write data to filePath, creating parent directories.
 * @param {string} filePath
 * @param {string} data %name% placeholders are replaced from info
 * @param {Record<string, unknown>} [info]
 * @param {boolean} [force] overwrite an existing file
 * @throws {Error} when filePath exists and force is false
 */
export function createFile(filePath, data, info = {}, force = false) {
  if (fs.existsSync(filePath) && !force) {
    throw new Error(`${filePath} already exists`)
  }
  mkDir(path.dirname(filePath))
  const output = data.replace(/%(\w+)%/g, (_, m1) => info[m1])
  fs.writeFileSync(filePath, output)
}

/** @param {string} dirPath */
function createMsg(dirPath) {
  console.log(`\x1b[32mcreate\x1b[0m: ${dirPath}`)
}

/** @param {string} msg */
function warningMsg(msg) {
  console.error(`\x1b[31mwarning\x1b[0m: ${msg}`)
}

/**
 * mkdir -p
 * @param {string} dstPath
 * @throws {Error} when dstPath exists and isn't a directory
 */
export function mkDir(dstPath) {
  if (fs.existsSync(dstPath)) {
    if (fs.lstatSync(dstPath).isDirectory()) return
    throw new Error(`EEXIST but not a directory: '${dstPath}'`)
  }
  fs.mkdirSync(dstPath, { recursive: true })
  createMsg(dstPath)
}

/**
 * @param {string} dir
 * @returns {string | undefined} the short commit id of dir's HEAD
 */
export const getGitCommitId = (dir) =>
  child
    .spawnSync('git', ['-C', dir, 'show', '--format=%h', '--no-patch'])
    .stdout?.toString()
    ?.trim()

/**
 * @param {string} pkgDir
 * @returns {string} the package.json version, plus /commit-id in a git checkout: '1.1.2/45e3812'
 */
export function getVersion(pkgDir) {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'),
  )
  let version = pkg.version

  if (fs.existsSync(path.join(pkgDir, '.git'))) {
    const commitId = getGitCommitId(pkgDir)
    if (commitId) version += `/${commitId}`
  }

  return version
}
