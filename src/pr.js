import { execJSON as _execJSON, glabPaginated } from './exec.js'
import { detect as _detect } from './platform.js'

// Mutable deps object for testing — tests can replace these via _deps.execJSON = mock
export const _deps = {
  execJSON: _execJSON,
  detect: _detect,
}

export class MultipleMRsError extends Error {
  constructor(candidates) {
    super('Multiple merge requests found for this branch. Use --pr <number> to select one.')
    this.candidates = candidates
  }
}

function listBranchMRs(owner, repo, branch) {
  const projectId = encodeURIComponent(`${owner}/${repo}`)
  const branchParam = encodeURIComponent(branch)
  const mrs = _deps.execJSON(
    'glab',
    glabPaginated(`projects/${projectId}/merge_requests?source_branch=${branchParam}&state=opened`)
  )
  return mrs.map((mr) => ({
    number: mr.iid,
    title: mr.title,
    target: mr.target_branch,
    draft: mr.draft || mr.work_in_progress || false,
    author: mr.author?.username || null,
    url: mr.web_url,
  }))
}

// Same reasoning as detect(): several modules ask for the PR within one
// invocation, so resolve it once per target + number.
export const _cache = new Map()

export function findPR(options = {}) {
  const key = `${options.repo ?? ''}|${options.remote ?? ''}|${options.number ?? ''}`
  if (!_cache.has(key)) {
    _cache.set(key, findPRUncached(options))
  }
  return _cache.get(key)
}

function findPRUncached(options) {
  const { platform, owner, repo, branch, source } = _deps.detect(options)
  const number = options.number
  if (number !== undefined && number !== null && !/^[1-9]\d*$/.test(String(number))) {
    throw new Error(`Invalid --pr value (expected a positive integer): ${number}`)
  }
  const overridden = source !== undefined && source !== 'default'
  // note: source is undefined only under test mocks; real detect() always sets it

  if (platform === 'github') {
    return findGitHubPR(owner, repo, number, overridden)
  }

  return findGitLabMR(owner, repo, branch, number)
}

function findGitHubPR(owner, repo, number, overridden) {
  const args = ['pr', 'view']
  if (number) {
    args.push(String(number))
  }
  if (number || overridden) {
    args.push('--repo', `${owner}/${repo}`)
  }
  args.push('--json', 'number,title,url,state,author,headRefOid')

  const data = _deps.execJSON('gh', args)

  return {
    platform: 'github',
    number: data.number,
    title: data.title,
    url: data.url,
    state: data.state,
    author: data.author?.login || null,
    headSha: data.headRefOid || null,
  }
}

function toGitLabPR(data) {
  return {
    platform: 'gitlab',
    number: data.iid,
    title: data.title,
    url: data.web_url,
    state: data.state,
    author: data.author?.username || null,
    headSha: data.sha || null,
  }
}

function findGitLabMR(owner, repo, branch, number) {
  const projectId = encodeURIComponent(`${owner}/${repo}`)

  if (number) {
    return toGitLabPR(_deps.execJSON('glab', ['api', `projects/${projectId}/merge_requests/${number}`]))
  }

  const mrs = listBranchMRs(owner, repo, branch)

  if (mrs.length > 1) {
    throw new MultipleMRsError(mrs)
  }

  if (mrs.length === 1) {
    return toGitLabPR(_deps.execJSON('glab', ['api', `projects/${projectId}/merge_requests/${mrs[0].number}`]))
  }

  // 0 MRs — use glab mr view for its standard error message
  return toGitLabPR(_deps.execJSON('glab', ['mr', 'view', '--output', 'json']))
}
