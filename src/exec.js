import { execFileSync } from 'node:child_process'

// Node's default maxBuffer is 1 MiB. CI logs and large PR comment lists exceed
// that routinely, so allow up to 64 MiB and fail with a readable message beyond.
export const MAX_BUFFER = 64 * 1024 * 1024

// Every subprocess is spawned without a shell: arguments are passed as argv, so
// user-supplied values (PR numbers, discussion ids, reply bodies) can never be
// interpreted as shell syntax.
export function execText(file, args = [], options = {}) {
  try {
    return execFileSync(file, args, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: MAX_BUFFER,
      ...options,
    }).trim()
  } catch (err) {
    if (err.code === 'ENOBUFS') {
      const limit = Math.round((options.maxBuffer ?? MAX_BUFFER) / 1024 / 1024)
      throw new Error(`Output of \`${[file, ...args].join(' ').slice(0, 120)}\` exceeds ${limit} MiB`)
    }
    const wrapped = new Error(err.stderr?.toString().trim() || err.message)
    wrapped.code = err.code
    throw wrapped
  }
}

// Older glab versions print one JSON array per page, back to back
function splitTopLevelArrays(text) {
  const pages = []
  let depth = 0
  let inString = false
  let escaped = false
  let start = -1

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
    } else if (ch === '"') {
      inString = true
    } else if (ch === '[' || ch === '{') {
      if (depth === 0) {
        if (ch !== '[') {
          return null
        }
        start = i
      }
      depth++
    } else if (ch === ']' || ch === '}') {
      depth--
      if (depth === 0) {
        pages.push(text.slice(start, i + 1))
      }
    } else if (depth === 0 && !/\s/.test(ch)) {
      return null
    }
  }

  return depth === 0 && pages.length ? pages : null
}

function parseJSON(text) {
  try {
    return JSON.parse(text)
  } catch (err) {
    const pages = splitTopLevelArrays(text)
    if (!pages) {
      throw err
    }
    return pages.flatMap((page) => JSON.parse(page))
  }
}

// glab api arguments for a fully paginated list endpoint
export function glabPaginated(endpoint) {
  const separator = endpoint.includes('?') ? '&' : '?'
  return ['api', `${endpoint}${separator}per_page=100`, '--paginate']
}

export function execJSON(file, args = [], options = {}) {
  const text = execText(file, args, options)
  try {
    return parseJSON(text)
  } catch {
    throw new Error(`Expected JSON from: ${[file, ...args].join(' ')}\nGot: ${text.slice(0, 200)}`)
  }
}
