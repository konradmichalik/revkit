import { execText } from './exec.js'
import { resolveTarget } from './target.js'

// One CLI invocation resolves the same target several times (status runs pr,
// comments and checks). The answer cannot change within a process, so cache it.
// Failures are not cached.
export const _cache = new Map()

export function detect(options = {}) {
  const key = `${options.repo ?? ''}|${options.remote ?? ''}`
  if (!_cache.has(key)) {
    _cache.set(key, detectUncached(options))
  }
  return _cache.get(key)
}

function detectUncached(options) {
  const target = resolveTarget(options)
  const branch = execText('git', ['branch', '--show-current'])
  const platform = detectPlatform(target.host)

  return {
    platform,
    owner: target.owner,
    repo: target.repo,
    branch,
    remote: target.remote,
    source: target.source,
    host: target.host,
  }
}

function detectPlatform(host) {
  if (/github/i.test(host)) {
    requireCLI('gh', 'https://cli.github.com/')
    return 'github'
  }

  if (/gitlab/i.test(host)) {
    requireCLI('glab', 'https://gitlab.com/gitlab-org/cli')
    return 'gitlab'
  }

  // Fallback: self-hosted GitLab on a non-gitlab host — trust glab only if
  // it is authenticated for this specific host
  if (isGlabAuthenticated(host)) {
    return 'gitlab'
  }

  throw new Error(`Unknown platform for host: ${host}`)
}

function isGlabAuthenticated(host) {
  try {
    execText('glab', ['auth', 'status', '--hostname', host])
    return true
  } catch {
    return false
  }
}

// Only check that the CLI is installed. `auth status` would cost a network
// round trip on every invocation; an unauthenticated CLI fails on the first
// real API call anyway, with its own "run gh/glab auth login" message.
function requireCLI(bin, url) {
  try {
    execText(bin, ['--version'])
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error(`${bin} CLI not found. Install it from ${url}`)
    }
    throw err
  }
}
