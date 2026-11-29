'use strict'

/**
 * scripts/lib/workflow-condition.js
 *
 * Evaluates the subset of GitHub Actions `if:` expressions this repository uses, so a
 * test can ask the real question instead of grepping for a substring: "with `main` red on
 * derived-artifact drift alone, does the `regen` job actually run?"
 *
 * Why it exists: on 2026-11-29 `main` was red five times and each repair was a manual
 * fix-forward, because `regen` declared `needs: [verify, ...]` and a red `verify` skipped
 * the one job that could rebuild the drifted artifacts. Fixing that by editing YAML is
 * untestable unless the condition can be evaluated, and the deadlock has to stay dead: a
 * test that only asserts the string "derived-artifact-drift" appears in the file would
 * pass with the condition inverted.
 *
 * Supported: `&&`, `||`, `!`, parentheses, `==`, `!=`, quoted strings, dotted paths and
 * zero-argument function calls (`always()`, `success()`, `failure()`, `cancelled()`).
 * Not supported: object filters (`.*.x`), `contains()`, `startsWith()`, arithmetic. The
 * evaluator throws on anything it cannot parse, so an unsupported expression fails the
 * test loudly instead of reading as false.
 */

/**
 * Splits an expression into tokens.
 * @param {string} text
 * @returns {Array<{ type: string, value: string }>}
 */
function tokenize(text) {
  const tokens = []
  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (/\s/.test(char)) {
      index += 1
      continue
    }
    const pair = text.slice(index, index + 2)
    if (pair === '&&' || pair === '||' || pair === '==' || pair === '!=') {
      tokens.push({ type: 'op', value: pair })
      index += 2
      continue
    }
    if (char === '(' || char === ')' || char === '!' || char === '.') {
      tokens.push({ type: char, value: char })
      index += 1
      continue
    }
    if (char === "'") {
      const end = text.indexOf("'", index + 1)
      if (end === -1) throw new Error(`unterminated string at ${index}`)
      tokens.push({ type: 'string', value: text.slice(index + 1, end) })
      index = end + 1
      continue
    }
    const ident = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(text.slice(index))
    if (!ident) throw new Error(`unexpected character ${JSON.stringify(char)} at ${index}`)
    tokens.push({ type: 'ident', value: ident[0] })
    index += ident[0].length
  }
  return tokens
}

/**
 * Walks a dotted path through the evaluation context.
 * @param {string[]} path
 * @param {Record<string, unknown>} context
 * @returns {unknown} undefined when any segment is missing.
 */
function resolvePath(path, context) {
  /** @type {unknown} */
  let current = context
  for (const segment of path) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    current = /** @type {Record<string, unknown>} */ (current)[segment]
  }
  return current
}

/**
 * Calls a zero-argument workflow function.
 *
 * `always()` is true by default; the others default to a success run, which is what a job
 * condition assumes unless the test says otherwise.
 *
 * @param {string} name
 * @param {{ functions?: Record<string, () => boolean>, success?: boolean }} context
 * @returns {boolean}
 */
function callFunction(name, context) {
  const provided = context.functions && context.functions[name]
  if (typeof provided === 'function') return Boolean(provided())
  if (name === 'always') return true
  if (name === 'success') return context.success !== false
  if (name === 'failure' || name === 'cancelled') return false
  throw new Error(`unsupported workflow function: ${name}()`)
}

/**
 * @param {unknown} left
 * @param {unknown} right
 * @returns {boolean}
 */
function looseEquals(left, right) {
  if (typeof left === 'boolean' && typeof right === 'boolean') return left === right
  return String(left) === String(right)
}

/**
 * Evaluates an `if:` expression.
 *
 * @param {string} expression
 * @param {Record<string, unknown>} [context] - the `github` and `needs` objects the
 *   condition reads, plus optional `functions`.
 * @returns {boolean}
 */
function evaluateCondition(expression, context = {}) {
  const tokens = tokenize(String(expression).replace(/\s+/g, ' ').trim())
  let position = 0

  const peek = () => tokens[position]
  const take = () => tokens[position++]
  const expect = (type) => {
    const token = take()
    if (!token || token.type !== type) throw new Error(`expected ${type} at token ${position}`)
    return token
  }

  function parseOr() {
    let value = parseAnd()
    while (peek() && peek().type === 'op' && peek().value === '||') {
      take()
      const right = parseAnd()
      value = Boolean(value) || Boolean(right)
    }
    return value
  }

  function parseAnd() {
    let value = parseNot()
    while (peek() && peek().type === 'op' && peek().value === '&&') {
      take()
      const right = parseNot()
      value = Boolean(value) && Boolean(right)
    }
    return value
  }

  function parseNot() {
    if (peek() && peek().type === '!') {
      take()
      return !parseNot()
    }
    return parseComparison()
  }

  function parseComparison() {
    const left = parsePrimary()
    const operator = peek()
    if (
      operator &&
      operator.type === 'op' &&
      (operator.value === '==' || operator.value === '!=')
    ) {
      take()
      const right = parsePrimary()
      const equal = looseEquals(left, right)
      return operator.value === '==' ? equal : !equal
    }
    return left
  }

  function parsePrimary() {
    const token = peek()
    if (!token) throw new Error('unexpected end of expression')
    if (token.type === '(') {
      take()
      const value = parseOr()
      expect(')')
      return value
    }
    if (token.type === 'string') {
      take()
      return token.value
    }
    if (token.type === 'ident') {
      take()
      const path = [token.value]
      while (peek() && peek().type === '.') {
        take()
        path.push(expect('ident').value)
      }
      if (peek() && peek().type === '(') {
        take()
        expect(')')
        return callFunction(path.join('.'), context)
      }
      return resolvePath(path, context)
    }
    throw new Error(`unexpected token ${token.value}`)
  }

  const value = parseOr()
  if (position !== tokens.length) throw new Error(`trailing tokens at ${position}`)
  return Boolean(value)
}

module.exports = { evaluateCondition, tokenize }
