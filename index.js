/**
 * dsh-auto-resume — keep working through network/model failures without the
 * user typing "继续".
 *
 * Two layers, verified against the agent loop's request-error waterfall:
 *
 *  Layer 1 (same turn, same step — zero extra turns):
 *    `agent/request-error` is a waterfall. `@deepseek-ai/dsh-llm-retry`
 *    (core) runs first and retries per its provider policy; when it declines
 *    (policy exhausted, or no policy for this provider) this plugin takes the
 *    failure over. For transient failures (network, 429, 5xx, timeout,
 *    overloaded) it backs off and returns `{ kind: "retry" }` WITHOUT calling
 *    `next()`. The loop then re-prepares and re-sends the identical request
 *    inside the SAME turn and SAME step — `turn/start`/`step/start` are only
 *    appended once per step, so the turn counter never moves.
 *
 *  Layer 2 (opt-in, default OFF): when the same-step retry budget is
 *    exhausted and the turn still dies, a delayed `agent.followup()` can be
 *    armed to auto-continue. Disabled by default: quota/billing-style
 *    failures should stop and let the user intervene manually (e.g. switch
 *    models), because retrying or continuing cannot fix them.
 *
 * Permanent failures (auth, quota, billing, bad request, invalid model) pass
 * straight through untouched — only transient errors are retried.
 */

const DEFAULTS = Object.freeze({
  // Layer 1: same-turn/same-step retries offered back to the loop after
  // llm-retry declines. Each one re-sends the identical request in place.
  maxSameStepRetries: 8,
  baseDelayMs: 2000,
  maxDelayMs: 60000,
  // Layer 2 (opt-in, default OFF): when the budget is exhausted and the turn
  // dies, follow up with a continuation prompt automatically. Default OFF —
  // quota-style failures should stop and let the user intervene manually
  // (e.g. switch models after a quota failure) instead of auto-continuing.
  autoContinue: false,
  maxAutoContinues: 3,
  continueDelayMs: 15000,
  // Failure codes treated as transient. Compared case-insensitively as
  // substrings, so "NETWORK_ERROR", "network_error", "HTTP_503" all match.
  transientCodes: [
    'NETWORK_ERROR',
    'HTTP_429',
    'HTTP_500',
    'HTTP_502',
    'HTTP_503',
    'HTTP_504',
    'HTTP_520',
    'HTTP_521',
    'HTTP_522',
    'HTTP_523',
    'HTTP_524',
    'TIMEOUT',
    'ECONNRESET',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'EPIPE',
    'OVERLOADED',
    'RATE_LIMITED',
    'SERVICE_UNAVAILABLE',
  ],
  // Also treat these message wordings as transient (fetch failed, socket hang
  // up, network, overloaded, timed out, ...). Compared case-insensitively.
  matchMessage: true,
  messageHints: [
    'fetch failed',
    'socket hang up',
    'network',
    'overloaded',
    'timed out',
    'timeout',
    'econnreset',
    'econnrefused',
    'etimedout',
    'eai_again',
    'service unavailable',
    'temporarily unavailable',
    'try again',
    'bad gateway',
    'gateway time',
    'connection reset',
    'connection refused',
    'socket closed',
    'other side closed',
    'stream ended unexpectedly',
  ],
  language: 'zh',
  // Failures that cannot succeed no matter how often they are retried:
  // quota/billing/auth/bad-request style. Detected via codes and message
  // wording; these stop immediately and hand control back to the user.
  permanentCodes: [
    'HTTP_401',
    'HTTP_402',
    'HTTP_403',
    'HTTP_400',
    'HTTP_404',
    'HTTP_422',
    'AUTH',
    'FORBIDDEN',
    'UNAUTHORIZED',
    'QUOTA',
    'BILLING',
    'INSUFFICIENT',
    'BAD_REQUEST',
    'INVALID_MODEL',
    'MODEL_NOT_FOUND',
    'MODEL_UNAVAILABLE',
  ],
  permanentHints: [
    'quota',
    'insufficient',
    'balance',
    'billing',
    'payment required',
    'credit',
    '额度',
    '余额',
    '配额',
    '欠费',
    'not logged in',
    'invalid api key',
    'authentication',
    'unauthorized',
    'forbidden',
    'model not found',
    'model unavailable',
    'model is not available',
    'no permission',
  ],
})

/** Coerce a config value to a finite number, falling back when unusable. */
function finite(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

/** Clamp a value into an inclusive range. */
function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value))
}

/** Normalize the bundle config once; patch rows may be partial or absent. */
function normalizeConfig(raw) {
  const input = raw !== null && typeof raw === 'object' ? raw : {}
  const codes = Array.isArray(input.transientCodes)
    ? input.transientCodes.filter((code) => typeof code === 'string' && code.trim() !== '').map((code) => code.toLowerCase())
    : DEFAULTS.transientCodes.map((code) => code.toLowerCase())
  const hints = Array.isArray(input.messageHints)
    ? input.messageHints.filter((hint) => typeof hint === 'string' && hint.trim() !== '').map((hint) => hint.toLowerCase())
    : DEFAULTS.messageHints.map((hint) => hint.toLowerCase())
  const permanentCodes = Array.isArray(input.permanentCodes)
    ? input.permanentCodes.filter((code) => typeof code === 'string' && code.trim() !== '').map((code) => code.toLowerCase())
    : DEFAULTS.permanentCodes.map((code) => code.toLowerCase())
  const permanentHints = Array.isArray(input.permanentHints)
    ? input.permanentHints.filter((hint) => typeof hint === 'string' && hint.trim() !== '').map((hint) => hint.toLowerCase())
    : DEFAULTS.permanentHints.map((hint) => hint.toLowerCase())
  return {
    maxSameStepRetries: Math.max(0, Math.round(finite(input.maxSameStepRetries, DEFAULTS.maxSameStepRetries))),
    baseDelayMs: Math.max(0, finite(input.baseDelayMs, DEFAULTS.baseDelayMs)),
    maxDelayMs: Math.max(finite(input.baseDelayMs ?? DEFAULTS.baseDelayMs, DEFAULTS.baseDelayMs), finite(input.maxDelayMs, DEFAULTS.maxDelayMs)),
    autoContinue: input.autoContinue === true,
    maxAutoContinues: Math.max(0, Math.round(finite(input.maxAutoContinues, DEFAULTS.maxAutoContinues))),
    continueDelayMs: Math.max(0, finite(input.continueDelayMs, DEFAULTS.continueDelayMs)),
    transientCodes: codes.length > 0 ? codes : DEFAULTS.transientCodes,
    matchMessage: input.matchMessage !== false,
    messageHints: hints,
    permanentCodes,
    permanentHints,
    language: String(input.language ?? DEFAULTS.language).toLowerCase().startsWith('en') ? 'en' : 'zh',
  }
}

/**
 * Whether one failure can never succeed by retrying: quota/billing/auth/
 * bad-request style. Detected via codes first, then message wording.
 */
function isPermanent(failure, config) {
  if (failure === null || typeof failure !== 'object') return false
  const code = typeof failure.code === 'string' ? failure.code.toLowerCase() : ''
  if (code !== '' && config.permanentCodes.some((needle) => code.includes(needle))) return true
  const message = typeof failure.message === 'string' ? failure.message.toLowerCase() : String(failure)
  return config.permanentHints.some((hint) => message.includes(hint))
}

/**
 * Whether one model failure is transient and worth retrying/continuing.
 * Codes are compared as lowercase substrings; messages get the hint scan too.
 */
function isTransient(failure, config) {
  if (failure === null || typeof failure !== 'object') return false
  const code = typeof failure.code === 'string' ? failure.code.toLowerCase() : ''
  if (code !== '' && config.transientCodes.some((needle) => code.includes(needle))) return true
  if (!config.matchMessage) return false
  const message = typeof failure.message === 'string' ? failure.message.toLowerCase() : String(failure)
  return config.messageHints.some((hint) => message.includes(hint))
}

/** Format one failure for logs. */
function describeFailure(failure) {
  if (failure === null || typeof failure !== 'object') return String(failure)
  const code = typeof failure.code === 'string' ? failure.code : ''
  const message = typeof failure.message === 'string' ? failure.message : ''
  return code !== '' ? `${code}: ${message}`.trim() : message || JSON.stringify(failure)
}

/** Exponential backoff with a hard cap. */
function backoffMs(config, attempt) {
  const exponent = Math.min(attempt - 1, 10)
  return Math.min(config.baseDelayMs * 2 ** exponent, config.maxDelayMs)
}

/**
 * Await a delay, resolving false the moment the signal aborts.
 * Resolves true once the full delay elapsed.
 */
function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false)
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      resolve(false)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** The continuation prompt Layer 2 lands in the inbox. */
function continuePrompt(config) {
  if (config.language === 'en') {
    return [
      'The previous turn ended early because the model or network request failed transiently (it was not your decision to stop).',
      '',
      'Continue the task from where it stopped. The full history above is intact:',
      '1. Re-read the recent steps to find the exact point where work stopped.',
      '2. Resume from there; do not redo finished work.',
      '3. If the failure repeats, report it briefly and keep going with what you can verify.',
    ].join('\n')
  }
  return [
    '上一轮因网络或模型请求临时失败而提前中断（不是你主动停止的）。',
    '',
    '请从停下的地方继续任务。完整历史都在上面：',
    '1. 回看最近几步，定位工作实际停住的确切位置。',
    '2. 从那里接着做，不要重复已完成的工作。',
    '3. 如果失败再次发生，简要说明后继续推进你能验证的部分。',
  ].join('\n')
}

/** Resolve a Host service this plugin can live without. */
function serviceOf(ctx, name) {
  if (ctx === undefined || ctx === null) return undefined
  try {
    if (typeof ctx.get === 'function') return ctx.get(name)
  } catch {
    // Lookup API changed shape: fall through to the property.
  }
  return ctx[name]
}

/** Activate the bundle. */
export async function apply(ctx, rawConfig) {
  // Mutable so the settings page can hot-reload values without a restart.
  const config = normalizeConfig(rawConfig)
  // Per-session retry bookkeeping: last seen failure key + attempt count.
  const state = new Map()
  // Armed continuation timers, keyed by session id.
  const armed = new Map()
  // Sessions already auto-continued, so the cap is enforced, not looped.
  const continued = new Set()

  ctx.effect(() => {
    const disposers = []

    // Same-origin config route for the settings page: GET reads the live
    // config, POST writes it (hot effect, no restart needed).
    try {
      const web = serviceOf(ctx, 'webServer')
      if (web !== undefined && typeof web.register === 'function') {
        disposers.push(
          ctx.effect(() => web.register({
            kind: 'exact',
            path: '/auto-resume/config',
            resource: async (request) => {
              if (request.method !== 'GET' && request.method !== 'POST') return new Response(null, { status: 405 })
              if (request.method === 'GET') {
                return new Response(JSON.stringify({ ok: true, config }), {
                  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
                })
              }
              const body = await request.json().catch(() => null)
              if (body === null || typeof body !== 'object') {
                return new Response(JSON.stringify({ ok: false, error: 'invalid json' }), {
                  status: 400, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
                })
              }
              try {
                // Object.assign keeps the same object reference so every
                // closure that captured `config` sees the update at once.
                Object.assign(config, normalizeConfig({ ...config, ...body }))
                return new Response(JSON.stringify({ ok: true, config }), {
                  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
                })
              } catch (error) {
                return new Response(JSON.stringify({ ok: false, error: String(error) }), {
                  status: 400, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
                })
              }
            },
          }), 'auto-resume: config route'),
        )
      }
    } catch {
      // No webServer on this build: the YAML stays the only config path.
    }

    disposers.push(
      ctx.on('agent/request-error', async (payload, next) => {
        const { agent, turn, step, failure, signal } = payload
        // Never fight a user abort.
        if (signal?.aborted) return next()
        // Permanent failures (quota, billing, auth, bad request) cannot
        // succeed by retrying: stop immediately and hand control back to
        // the user, who may switch models or fix credentials.
        if (isPermanent(failure, config)) {
          ctx.logger?.warn?.(`auto-resume: ${agent.id} turn ${turn} step ${step} permanent failure (${describeFailure(failure)}); not retrying — waiting for manual intervention`)
          return next()
        }
        if (!isTransient(failure, config)) return next()

        const sessionId = agent.session.id
        const key = `${sessionId}:${turn}:${step}`
        const record = state.get(sessionId)
        // A new turn/step starts a fresh budget; same key keeps counting.
        if (record?.key !== key) state.set(sessionId, { key, count: 1 })
        else record.count += 1
        const attempt = record.count

        if (attempt > config.maxSameStepRetries) {
          // Same-step retries exhausted: let the turn die. Auto-continue is
          // opt-in; by default the failure surfaces and the user decides
          // (switch models, wait, retry manually).
          if (config.autoContinue) armContinue(ctx, agent, config, armed, continued)
          ctx.logger?.warn?.(`auto-resume: ${agent.id} turn ${turn} step ${step} still failing after ${config.maxSameStepRetries} same-step retries (${describeFailure(failure)}); ${config.autoContinue ? 'arming auto-continue' : 'stopping for manual intervention'}`)
          return next()
        }

        const waitMs = backoffMs(config, attempt)
        ctx.logger?.info?.(`auto-resume: ${agent.id} turn ${turn} step ${step} transient failure (${describeFailure(failure)}); retrying in place (attempt ${attempt}/${config.maxSameStepRetries})`)
        const fired = await delay(waitMs, signal)
        if (!fired || signal?.aborted) return next()
        // Returning { kind: "retry" } WITHOUT calling next() re-sends the
        // identical request inside the same turn and step — no new turn.
        return { kind: 'retry' }
      }),
    )

    return () => {
      for (const dispose of disposers) {
        try {
          dispose?.()
        } catch {
          // Disposal must not take the plugin down mid-shutdown.
        }
      }
      for (const timer of armed.values()) clearTimeout(timer)
      armed.clear()
      state.clear()
      continued.clear()
    }
  }, 'auto-resume activation')
}

/** Arm one delayed continuation followup for a session. */
function armContinue(ctx, agent, config, armed, continued) {
  const sessionId = agent.session.id
  if (armed.has(sessionId)) return
  if (continued.size >= config.maxAutoContinues && !continued.has(sessionId)) {
    // Global cap reached: stop auto-continuing; surface the failure instead.
    ctx.logger?.warn?.(`auto-resume: auto-continue budget (${config.maxAutoContinues}) reached; leaving the turn ended for ${agent.id}`)
    return
  }
  const timer = setTimeout(() => {
    armed.delete(sessionId)
    try {
      agent.followup(continuePrompt(config))
      continued.add(sessionId)
      ctx.logger?.info?.(`auto-resume: auto-continued ${agent.id} after transient failures`)
    } catch (error) {
      ctx.logger?.warn?.(`auto-resume: followup for ${agent.id} failed: ${String(error)}`)
    }
  }, config.continueDelayMs)
  armed.set(sessionId, timer)
}
