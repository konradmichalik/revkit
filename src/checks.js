import { execJSON, execText, glabPaginated } from './exec.js'
import { detect } from './platform.js'
import { findPR } from './pr.js'

export const _deps = { detect, execJSON, execText, findPR }

// Multiple checks share the requested name — mirrors MultipleMRsError so bin can
// emit the same exit-code-2 disambiguation envelope with candidates as JSON.
export class MultipleChecksError extends Error {
  constructor(candidates) {
    super('Multiple checks match this name. Disambiguate with an exact name.')
    this.candidates = candidates
  }
}

const DEFAULT_TAIL = 100

export function listChecks(options = {}) {
  const ctx = _deps.detect(options)
  const pr = _deps.findPR(options)

  if (ctx.platform === 'github') {
    return listGitHubChecks(ctx, pr)
  }

  return listGitLabChecks(ctx, pr)
}

function listGitHubChecks(ctx, pr) {
  const { runs, statuses } = fetchGitHubChecks(ctx, pr)

  return deduplicateChecks([
    ...runs.map((run) => ({
      name: run.name,
      state: mapGitHubCheckState(run),
      conclusion: run.output?.title || run.output?.summary?.slice(0, 200) || null,
      duration: calcDuration(run.started_at, run.completed_at),
      url: run.html_url || null,
    })),
    ...statuses.map((s) => ({
      name: s.context,
      state: mapGitHubStatusState(s.state),
      conclusion: s.description || null,
      duration: null,
      url: s.target_url || null,
    })),
  ])
}

// Raw check runs and commit statuses for the PR head, all pages. Both endpoints
// return an object per page, so --jq unwraps each page to its array and the
// concatenated per-page arrays are merged by execJSON.
function fetchGitHubChecks(ctx, pr) {
  if (!pr.headSha) {
    throw new Error('No head SHA available for this PR')
  }
  const base = `repos/${ctx.owner}/${ctx.repo}/commits/${pr.headSha}`
  const pages = (endpoint, key) =>
    _deps.execJSON('gh', ['api', `${base}/${endpoint}?per_page=100`, '--paginate', '--jq', `.${key}`])

  return { runs: pages('check-runs', 'check_runs'), statuses: pages('status', 'statuses') }
}

// The same name can appear more than once: a check run and a commit status for
// the same context, or two workflows with an identically named job. Keep the
// worst state so a failing duplicate is never hidden; on a tie prefer the entry
// that carries a conclusion text.
const STATE_RANK = { success: 0, pending: 1, failure: 2 }

function deduplicateChecks(checks) {
  const seen = new Map()
  for (const check of checks) {
    const existing = seen.get(check.name)
    if (!existing || isPreferred(check, existing)) {
      seen.set(check.name, check)
    }
  }
  return [...seen.values()]
}

function isPreferred(candidate, existing) {
  const diff = (STATE_RANK[candidate.state] ?? 1) - (STATE_RANK[existing.state] ?? 1)
  if (diff !== 0) {
    return diff > 0
  }
  return existing.conclusion === null && candidate.conclusion !== null
}

function calcDuration(startedAt, completedAt) {
  if (!startedAt || !completedAt) {
    return null
  }
  return Math.round((new Date(completedAt) - new Date(startedAt)) / 1000)
}

function mapGitHubCheckState(run) {
  if (run.status !== 'completed') {
    return 'pending'
  }
  // neutral does not block merging on GitHub, so it counts as passing
  if (['success', 'skipped', 'neutral'].includes(run.conclusion)) {
    return 'success'
  }
  return 'failure'
}

function mapGitHubStatusState(state) {
  const map = {
    success: 'success',
    error: 'failure',
    failure: 'failure',
    pending: 'pending',
  }
  return map[state] || state
}

function listGitLabChecks(ctx, pr) {
  return fetchLatestGitLabJobs(ctx, pr).map((job) => ({
    name: job.name,
    state: mapGitLabState(job.status),
    conclusion: job.failure_reason || null,
    duration: job.duration !== null && job.duration !== undefined ? Math.round(job.duration) : null,
    url: job.web_url || null,
  }))
}

// The MR's latest pipeline, or null when it has none yet.
function latestGitLabPipeline(ctx, pr) {
  const projectId = encodeURIComponent(`${ctx.owner}/${ctx.repo}`)
  const pipelines = _deps.execJSON('glab', glabPaginated(`projects/${projectId}/merge_requests/${pr.number}/pipelines`))
  return pipelines[0] || null
}

// Jobs of the MR's latest pipeline, or [] when the MR has no pipeline yet.
function fetchLatestGitLabJobs(ctx, pr) {
  const pipeline = latestGitLabPipeline(ctx, pr)
  if (!pipeline) {
    return []
  }
  const projectId = encodeURIComponent(`${ctx.owner}/${ctx.repo}`)
  return _deps.execJSON('glab', glabPaginated(`projects/${projectId}/pipelines/${pipeline.id}/jobs`))
}

// Job and pipeline statuses share one vocabulary. Anything not known to have
// finished counts as pending, so a new or unlisted status can never read as
// success. A pipeline in `manual` waits on a blocking manual job.
const GITLAB_STATES = {
  success: 'success',
  skipped: 'success',
  failed: 'failure',
  canceled: 'failure',
}

function mapGitLabState(status) {
  return GITLAB_STATES[status] || 'pending'
}

// ── Pipeline summary (`status`) ────────────────────────────────────────────

// Overall pipeline state for `status`. GitHub has no single pipeline object, so
// the state is derived from the checks. GitLab already computes the pipeline
// status — including allow_failure and non-blocking manual jobs — so use it.
export function pipelineState(options = {}) {
  const ctx = _deps.detect(options)
  const pr = _deps.findPR(options)

  if (ctx.platform === 'github') {
    return summarizeChecks(listGitHubChecks(ctx, pr), `${pr.url}/checks`)
  }

  const pipeline = latestGitLabPipeline(ctx, pr)
  if (!pipeline) {
    return { state: 'none', url: null }
  }
  return { state: mapGitLabState(pipeline.status), url: pipeline.web_url || `${pr.url}/pipelines` }
}

function summarizeChecks(checks, url) {
  if (checks.length === 0) {
    return { state: 'none', url: null }
  }
  const state = checks.some((c) => c.state === 'failure')
    ? 'failure'
    : checks.some((c) => c.state === 'pending') ? 'pending' : 'success'
  return { state, url }
}

// ── Log fetching (`checks --log <name>`) ───────────────────────────────────

export function fetchCheckLog(name, options = {}) {
  const ctx = _deps.detect(options)
  const pr = _deps.findPR(options)
  const tail = options.tail || DEFAULT_TAIL
  const raw = options.raw || false

  if (ctx.platform === 'github') {
    return githubCheckLog(ctx, pr, name, { tail, raw })
  }

  return gitlabCheckLog(ctx, pr, name, { tail, raw })
}

function githubCheckLog(ctx, pr, name, { tail, raw }) {
  const target = matchOne(githubLogTargets(ctx, pr), name)

  // External (non-Actions) checks — commit statuses and app check-runs — expose
  // no logs via the API. Return log:null + the external URL instead of erroring.
  if (!target.jobId) {
    return { name: target.name, conclusion: target.conclusion, url: target.url, log: null }
  }

  const text = _deps.execText('gh', ['api', `repos/${ctx.owner}/${ctx.repo}/actions/jobs/${target.jobId}/logs`])

  return {
    name: target.name,
    conclusion: target.conclusion,
    url: target.url,
    log: processLog(text, { tail, raw }),
  }
}

// Build the set of named log targets from Actions check-runs (which carry a job
// id in their html_url) and commit statuses (external, never have logs).
function githubLogTargets(ctx, pr) {
  const { runs, statuses } = fetchGitHubChecks(ctx, pr)

  return [
    ...runs.map((run) => {
      const jobId = parseActionsJobId(run.html_url)
      return {
        name: run.name,
        conclusion: run.output?.title || null,
        jobId,
        url: jobId ? run.html_url : run.details_url || run.html_url || null,
      }
    }),
    ...statuses.map((s) => ({ name: s.context, conclusion: s.description || null, jobId: null, url: s.target_url || null })),
  ]
}

// Actions check-run html_url looks like
// https://github.com/{o}/{r}/actions/runs/{runId}/job/{jobId}
export function parseActionsJobId(htmlUrl) {
  const m = (htmlUrl || '').match(/\/actions\/runs\/\d+\/job\/(\d+)/)
  return m ? m[1] : null
}

function gitlabCheckLog(ctx, pr, name, { tail, raw }) {
  const jobs = fetchLatestGitLabJobs(ctx, pr)
  if (!jobs.length) {
    throw new Error('No pipeline found for this merge request')
  }

  const target = matchOne(
    jobs.map((j) => ({ name: j.name, id: j.id, conclusion: j.failure_reason || null, url: j.web_url || null })),
    name
  )

  const projectId = encodeURIComponent(`${ctx.owner}/${ctx.repo}`)
  const text = _deps.execText('glab', ['api', `projects/${projectId}/jobs/${target.id}/trace`])

  return {
    name: target.name,
    conclusion: target.conclusion,
    url: target.url,
    log: processLog(text, { tail, raw }),
  }
}

// Exact-name match with exit-code-2 disambiguation on duplicates.
function matchOne(targets, name) {
  const matches = targets.filter((t) => t.name === name)
  if (matches.length === 0) {
    throw new Error(`No check named "${name}" on this PR`)
  }
  if (matches.length > 1) {
    throw new MultipleChecksError(matches.map((m) => ({ name: m.name, url: m.url })))
  }
  return matches[0]
}

const ANSI = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*[A-Za-z]', 'g')
const GITHUB_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s/

// Bound and clean a raw log. ANSI escapes and (GitHub) per-line timestamps are
// pure token waste for an agent, so they are stripped by default; --raw opts out.
// Tailing keeps the last `tail` lines and reports whether anything was cut.
export function processLog(text, { tail = DEFAULT_TAIL, raw = false } = {}) {
  let lines = text.split('\n')
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop() // drop the empty element from a trailing newline
  }

  if (!raw) {
    lines = lines.map((line) => line.replace(GITHUB_TIMESTAMP, '').replace(ANSI, ''))
  }

  const totalLines = lines.length
  const truncated = totalLines > tail
  return {
    lines: truncated ? lines.slice(-tail) : lines,
    truncated,
    totalLines,
  }
}
