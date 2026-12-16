// Self-test for dsh-auto-resume failure classification.
// Extracts the DEFAULTS block from index.js and re-runs the same
// isPermanent/isTransient logic against representative failures.
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('./index.js', import.meta.url), 'utf8')
const start = src.indexOf('const DEFAULTS = Object.freeze({')
const end = src.indexOf('\n})', start)
if (start < 0 || end < 0) throw new Error('DEFAULTS block not found')
// slice from after "Object.freeze(" through the closing "}" of the block
const block = src.slice(start + 'const DEFAULTS = Object.freeze('.length, end + 2)
const DEFAULTS = (0, eval)(`(${block})`)

const cfg = {
  transientCodes: DEFAULTS.transientCodes.map((s) => s.toLowerCase()),
  matchMessage: true,
  messageHints: DEFAULTS.messageHints.map((s) => s.toLowerCase()),
  permanentCodes: DEFAULTS.permanentCodes.map((s) => s.toLowerCase()),
  permanentHints: DEFAULTS.permanentHints.map((s) => s.toLowerCase()),
}

function isPermanent(failure, config) {
  if (failure === null || typeof failure !== 'object') return false
  const code = typeof failure.code === 'string' ? failure.code.toLowerCase() : ''
  if (code !== '' && config.permanentCodes.some((n) => code.includes(n))) return true
  const message = typeof failure.message === 'string' ? failure.message.toLowerCase() : String(failure)
  return config.permanentHints.some((h) => message.includes(h))
}

function isTransient(failure, config) {
  if (failure === null || typeof failure !== 'object') return false
  const code = typeof failure.code === 'string' ? failure.code.toLowerCase() : ''
  if (code !== '' && config.transientCodes.some((n) => code.includes(n))) return true
  if (!config.matchMessage) return false
  const message = typeof failure.message === 'string' ? failure.message.toLowerCase() : String(failure)
  return config.messageHints.some((h) => message.includes(h))
}

const cases = [
  [{ code: 'NETWORK_ERROR', message: 'fetch failed' }, 'transient'],
  [{ code: 'HTTP_503', message: 'service unavailable' }, 'transient'],
  [{ code: 'HTTP_429', message: 'rate limit exceeded' }, 'transient'],
  [{ code: 'HTTP_429', message: 'insufficient quota, quota exceeded' }, 'permanent'],
  [{ code: '', message: 'User has exceeded the quota limit 额度已用尽' }, 'permanent'],
  [{ code: '', message: 'Insufficient Balance' }, 'permanent'],
  [{ code: 'HTTP_401', message: 'invalid api key' }, 'permanent'],
  [{ code: 'HTTP_400', message: 'model not found' }, 'permanent'],
  [{ code: 'HTTP_500', message: 'internal server error' }, 'transient'],
  [{ code: 'HTTP_504', message: 'gateway time-out' }, 'transient'],
  [{ code: 'UNKNOWN', message: 'something else entirely' }, 'none'],
]

let pass = 0
for (const [failure, want] of cases) {
  const got = isPermanent(failure, cfg) ? 'permanent' : isTransient(failure, cfg) ? 'transient' : 'none'
  const ok = got === want
  if (ok) pass += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${JSON.stringify(failure)} -> ${got} (want ${want})`)
}
console.log(`${pass}/${cases.length} passed`)
process.exit(pass === cases.length ? 0 : 1)
