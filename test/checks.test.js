import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execJSON as realExecJSON } from '../src/exec.js'
import { listChecks, fetchCheckLog, pipelineState, processLog, parseActionsJobId, MultipleChecksError, _deps } from '../src/checks.js'

const GITHUB_DETECT = { platform: 'github', owner: 'acme', repo: 'app', branch: 'feat/x' }
const GITLAB_DETECT = { platform: 'gitlab', owner: 'group/sub', repo: 'project', branch: 'feat/x' }

const PR = { number: 42, url: 'https://example.com/pr/42', headSha: 'abc123' }

describe('listChecks — GitHub', () => {
  let originalDetect, originalExecJSON, originalFindPR

  beforeEach(() => {
    originalDetect = _deps.detect
    originalExecJSON = _deps.execJSON
    originalFindPR = _deps.findPR
    _deps.detect = () => GITHUB_DETECT
    _deps.findPR = () => PR
  })

  afterEach(() => {
    _deps.detect = originalDetect
    _deps.execJSON = originalExecJSON
    _deps.findPR = originalFindPR
  })

  it('maps check runs with conclusion and duration', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
          name: 'Test Suite',
          status: 'completed',
          conclusion: 'success',
          output: { title: 'All 42 tests passed', summary: 'Full summary here' },
          started_at: '2026-01-01T10:00:00Z',
          completed_at: '2026-01-01T10:00:17Z',
          html_url: 'https://github.com/acme/app/actions/runs/1',
        }]
      }
      if (cmd.includes('/status')) {
        return []
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result.length, 1)
    assert.equal(result[0].name, 'Test Suite')
    assert.equal(result[0].state, 'success')
    assert.equal(result[0].conclusion, 'All 42 tests passed')
    assert.equal(result[0].duration, 17)
    assert.equal(result[0].url, 'https://github.com/acme/app/actions/runs/1')
  })

  it('maps commit statuses with description as conclusion', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return []
      }
      if (cmd.includes('/status')) {
        return [{
          context: 'coverage/coveralls',
          state: 'failure',
          description: 'Coverage decreased (-0.03%) to 95.458%',
          target_url: 'https://coveralls.io/builds/123',
        }]
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result.length, 1)
    assert.equal(result[0].name, 'coverage/coveralls')
    assert.equal(result[0].state, 'failure')
    assert.equal(result[0].conclusion, 'Coverage decreased (-0.03%) to 95.458%')
    assert.equal(result[0].duration, null)
    assert.equal(result[0].url, 'https://coveralls.io/builds/123')
  })

  it('deduplicates: prefers entry with conclusion over null', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
          name: 'coverage/coveralls',
          status: 'completed',
          conclusion: 'failure',
          output: {},
          started_at: null,
          completed_at: null,
          html_url: 'https://github.com/check/1',
        }]
      }
      if (cmd.includes('/status')) {
        return [{
          context: 'coverage/coveralls',
          state: 'failure',
          description: 'Coverage decreased (-0.03%)',
          target_url: 'https://coveralls.io/builds/123',
        }]
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result.length, 1)
    assert.equal(result[0].conclusion, 'Coverage decreased (-0.03%)')
    assert.equal(result[0].url, 'https://coveralls.io/builds/123')
  })

  it('maps pending check runs', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
          name: 'Build',
          status: 'in_progress',
          conclusion: null,
          output: {},
          started_at: '2026-01-01T10:00:00Z',
          completed_at: null,
          html_url: 'https://github.com/acme/app/actions/runs/2',
        }]
      }
      if (cmd.includes('/status')) {
        return []
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result[0].state, 'pending')
    assert.equal(result[0].duration, null)
  })

  it('throws when no headSha available', () => {
    _deps.findPR = () => ({ number: 42, url: 'https://example.com', headSha: null })

    assert.throws(() => listChecks(), { message: /No head SHA/ })
  })

  it('returns empty array when no check runs and no statuses', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return []
      }
      if (cmd.includes('/status')) {
        return []
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.deepEqual(result, [])
  })

  it('falls back to output.summary when output.title is absent', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
          name: 'Lint',
          status: 'completed',
          conclusion: 'failure',
          output: { title: null, summary: 'ESLint found 3 errors in 2 files' },
          started_at: '2026-01-01T10:00:00Z',
          completed_at: '2026-01-01T10:00:05Z',
          html_url: null,
        }]
      }
      if (cmd.includes('/status')) {
        return []
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result[0].conclusion, 'ESLint found 3 errors in 2 files')
  })
})

describe('listChecks — GitLab', () => {
  let originalDetect, originalExecJSON, originalFindPR

  beforeEach(() => {
    originalDetect = _deps.detect
    originalExecJSON = _deps.execJSON
    originalFindPR = _deps.findPR
    _deps.detect = () => GITLAB_DETECT
    _deps.findPR = () => PR
  })

  afterEach(() => {
    _deps.detect = originalDetect
    _deps.execJSON = originalExecJSON
    _deps.findPR = originalFindPR
  })

  it('maps GitLab jobs with failure_reason and duration', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('/pipelines')) {
        if (cmd.includes('/jobs')) {
          return [{
            name: 'phpunit',
            status: 'failed',
            failure_reason: 'script_failure',
            duration: 47.3,
            web_url: 'https://gitlab.com/job/1',
          }]
        }
        return [{ id: 999 }]
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result.length, 1)
    assert.equal(result[0].name, 'phpunit')
    assert.equal(result[0].state, 'failure')
    assert.equal(result[0].conclusion, 'script_failure')
    assert.equal(result[0].duration, 47)
    assert.equal(result[0].url, 'https://gitlab.com/job/1')
  })

  it('requests all pages of pipelines and jobs', () => {
    const calls = []
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      calls.push(cmd)
      return cmd.includes('/jobs') ? [] : [{ id: 99 }]
    }

    listChecks()

    assert.equal(calls.length, 2)
    for (const cmd of calls) {
      assert.match(cmd, /\?per_page=100 --paginate$/)
    }
  })

  it('returns empty array when no pipelines', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('/pipelines')) {
        return []
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.deepEqual(result, [])
  })

  it('maps success jobs with null conclusion', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('/pipelines')) {
        if (cmd.includes('/jobs')) {
          return [{
            name: 'lint',
            status: 'success',
            failure_reason: null,
            duration: 12,
            web_url: 'https://gitlab.com/job/2',
          }]
        }
        return [{ id: 100 }]
      }
      throw new Error(`Unexpected: ${cmd}`)
    }

    const result = listChecks()

    assert.equal(result[0].state, 'success')
    assert.equal(result[0].conclusion, null)
    assert.equal(result[0].duration, 12)
  })
})

const ESC = String.fromCharCode(27)

describe('processLog', () => {
  it('keeps all lines and reports totals when under the tail bound', () => {
    const out = processLog('a\nb\nc', { tail: 10 })
    assert.deepEqual(out.lines, ['a', 'b', 'c'])
    assert.equal(out.truncated, false)
    assert.equal(out.totalLines, 3)
  })

  it('tails to the last N lines and flags truncation', () => {
    const out = processLog('l1\nl2\nl3\nl4\nl5', { tail: 2 })
    assert.deepEqual(out.lines, ['l4', 'l5'])
    assert.equal(out.truncated, true)
    assert.equal(out.totalLines, 5)
  })

  it('drops the trailing empty line from a final newline', () => {
    const out = processLog('a\nb\n', { tail: 10 })
    assert.deepEqual(out.lines, ['a', 'b'])
    assert.equal(out.totalLines, 2)
  })

  it('strips GitHub per-line timestamps and ANSI escapes by default', () => {
    const raw = `2026-01-01T10:00:00.1234567Z ${ESC}[31mERROR${ESC}[0m boom`
    const out = processLog(raw, { tail: 10 })
    assert.deepEqual(out.lines, ['ERROR boom'])
  })

  it('--raw keeps timestamps and ANSI untouched', () => {
    const raw = `2026-01-01T10:00:00.1234567Z ${ESC}[31mERROR${ESC}[0m`
    const out = processLog(raw, { tail: 10, raw: true })
    assert.equal(out.lines[0], raw)
  })
})

describe('parseActionsJobId', () => {
  it('extracts the job id from an Actions check-run html_url', () => {
    assert.equal(
      parseActionsJobId('https://github.com/acme/app/actions/runs/123/job/456'),
      '456'
    )
  })

  it('returns null for a non-Actions url', () => {
    assert.equal(parseActionsJobId('https://coveralls.io/builds/789'), null)
    assert.equal(parseActionsJobId(null), null)
  })
})

describe('fetchCheckLog — GitHub', () => {
  let original
  beforeEach(() => {
    original = { detect: _deps.detect, execJSON: _deps.execJSON, execText: _deps.execText, findPR: _deps.findPR }
    _deps.detect = () => ({ platform: 'github', owner: 'acme', repo: 'app' })
    _deps.findPR = () => ({ number: 42, headSha: 'abc123' })
  })
  afterEach(() => {
    Object.assign(_deps, original)
  })

  it('fetches and processes an Actions job log', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
            name: 'Test Suite',
            output: { title: 'failed' },
            html_url: 'https://github.com/acme/app/actions/runs/1/job/99',
          }]
      }
      return []
    }
    _deps.execText = (...argv) => {
      const cmd = argv.flat().join(' ')
      assert.match(cmd, /actions\/jobs\/99\/logs/)
      return 'line1\nline2\n'
    }

    const result = fetchCheckLog('Test Suite', { tail: 100 })
    assert.equal(result.name, 'Test Suite')
    assert.equal(result.conclusion, 'failed')
    assert.equal(result.url, 'https://github.com/acme/app/actions/runs/1/job/99')
    assert.deepEqual(result.log.lines, ['line1', 'line2'])
    assert.equal(result.log.truncated, false)
  })

  it('returns log:null + external url for a non-Actions check-run', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [{
            name: 'CodeRabbit',
            output: { title: 'review' },
            html_url: 'https://github.com/apps/coderabbitai',
            details_url: 'https://coderabbit.ai/review/1',
          }]
      }
      return []
    }
    _deps.execText = () => assert.fail('must not fetch logs for an external check')

    const result = fetchCheckLog('CodeRabbit', {})
    assert.equal(result.log, null)
    assert.equal(result.url, 'https://coderabbit.ai/review/1')
  })

  it('returns log:null for a commit status (external)', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return []
      }
      return [{ context: 'coverage', description: 'ok', target_url: 'https://cov/1' }]
    }

    const result = fetchCheckLog('coverage', {})
    assert.equal(result.log, null)
    assert.equal(result.url, 'https://cov/1')
  })

  it('throws MultipleChecksError with candidates on an ambiguous name', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('check-runs')) {
        return [
            { name: 'build', output: {}, html_url: 'https://github.com/acme/app/actions/runs/1/job/1' },
            { name: 'build', output: {}, html_url: 'https://github.com/acme/app/actions/runs/1/job/2' },
          ]
      }
      return []
    }

    assert.throws(() => fetchCheckLog('build', {}), (err) => {
      assert.ok(err instanceof MultipleChecksError)
      assert.equal(err.candidates.length, 2)
      return true
    })
  })

  it('throws when no check matches the name', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      return cmd.includes('check-runs') ? [] : []
    }
    assert.throws(() => fetchCheckLog('ghost', {}), { message: /No check named "ghost"/ })
  })
})

describe('fetchCheckLog — GitLab', () => {
  let original
  beforeEach(() => {
    original = { detect: _deps.detect, execJSON: _deps.execJSON, execText: _deps.execText, findPR: _deps.findPR }
    _deps.detect = () => ({ platform: 'gitlab', owner: 'group/sub', repo: 'project' })
    _deps.findPR = () => ({ number: 7 })
  })
  afterEach(() => {
    Object.assign(_deps, original)
  })

  it('fetches a job trace from the latest pipeline', () => {
    _deps.execJSON = (...argv) => {
      const cmd = argv.flat().join(' ')
      if (cmd.includes('/merge_requests/7/pipelines')) {
        return [{ id: 500 }]
      }
      if (cmd.includes('/pipelines/500/jobs')) {
        return [{ name: 'phpunit', id: 900, failure_reason: 'script_failure', web_url: 'https://gitlab/job/900' }]
      }
      throw new Error(`Unexpected: ${cmd}`)
    }
    _deps.execText = (...argv) => {
      const cmd = argv.flat().join(' ')
      assert.match(cmd, /jobs\/900\/trace/)
      return 'trace line 1\ntrace line 2'
    }

    const result = fetchCheckLog('phpunit', { tail: 100 })
    assert.equal(result.name, 'phpunit')
    assert.equal(result.conclusion, 'script_failure')
    assert.deepEqual(result.log.lines, ['trace line 1', 'trace line 2'])
  })
})

describe('listChecks — GitHub pagination', () => {
  let original

  beforeEach(() => {
    original = { ...(_deps) }
    _deps.detect = () => GITHUB_DETECT
    _deps.findPR = () => PR
  })

  afterEach(() => {
    Object.assign(_deps, original)
  })

  it('requests every page and unwraps each page to its array', () => {
    const calls = []
    _deps.execJSON = (file, args) => {
      calls.push(args)
      return []
    }

    listChecks()

    assert.deepEqual(calls, [
      ['api', 'repos/acme/app/commits/abc123/check-runs?per_page=100', '--paginate', '--jq', '.check_runs'],
      ['api', 'repos/acme/app/commits/abc123/status?per_page=100', '--paginate', '--jq', '.statuses'],
    ])
  })

  it('merges check runs printed as one array per page', () => {
    const page = (from, to) => JSON.stringify(
      Array.from({ length: to - from }, (_, i) => ({ name: `job-${from + i}`, status: 'completed', conclusion: 'success' }))
    )
    const stdout = page(0, 100) + '\n' + page(100, 130) + '\n'
    _deps.execJSON = (file, args) => (args.includes('.check_runs')
      ? realExecJSON(process.execPath, ['-e', `process.stdout.write(${JSON.stringify(stdout)})`])
      : [])

    assert.equal(listChecks().length, 130)
  })
})

describe('listChecks — GitHub state mapping', () => {
  let original

  beforeEach(() => {
    original = { ...(_deps) }
    _deps.detect = () => GITHUB_DETECT
    _deps.findPR = () => PR
  })

  afterEach(() => {
    Object.assign(_deps, original)
  })

  const withRuns = (runs, statuses = []) => {
    _deps.execJSON = (file, args) => (args.includes('.check_runs') ? runs : statuses)
  }

  it('treats a neutral conclusion as success', () => {
    withRuns([{ name: 'lint', status: 'completed', conclusion: 'neutral' }])
    assert.equal(listChecks()[0].state, 'success')
  })

  it('keeps the failing entry when two checks share a name', () => {
    withRuns([
      { name: 'build', status: 'completed', conclusion: 'success' },
      { name: 'build', status: 'completed', conclusion: 'failure' },
    ])
    const result = listChecks()
    assert.equal(result.length, 1)
    assert.equal(result[0].state, 'failure')
  })

  it('keeps a pending duplicate over a successful one', () => {
    withRuns([
      { name: 'build', status: 'in_progress', conclusion: null },
      { name: 'build', status: 'completed', conclusion: 'success' },
    ])
    assert.equal(listChecks()[0].state, 'pending')
  })

  it('on equal state prefers the entry with a conclusion text', () => {
    withRuns(
      [{ name: 'ci/ext', status: 'completed', conclusion: 'success' }],
      [{ context: 'ci/ext', state: 'success', description: 'All good', target_url: 'https://ext/1' }]
    )
    assert.equal(listChecks()[0].conclusion, 'All good')
  })
})

describe('GitLab job and pipeline state', () => {
  let original

  beforeEach(() => {
    original = { ...(_deps) }
    _deps.detect = () => GITLAB_DETECT
    _deps.findPR = () => ({ number: 7, url: 'https://gitlab.com/group/sub/project/-/merge_requests/7' })
  })

  afterEach(() => {
    Object.assign(_deps, original)
  })

  const gitlab = ({ pipeline, jobs = [] }) => {
    _deps.execJSON = (file, args) => {
      const endpoint = args[1]
      if (endpoint.includes('/merge_requests/7/pipelines')) {
        return pipeline ? [pipeline] : []
      }
      if (endpoint.includes('/jobs')) {
        return jobs
      }
      throw new Error(`Unexpected: ${endpoint}`)
    }
  }

  it('maps unknown job statuses to pending, never success', () => {
    gitlab({
      pipeline: { id: 1, status: 'running' },
      jobs: ['waiting_for_resource', 'preparing', 'scheduled', 'canceling', 'manual'].map((status) => ({ name: status, status })),
    })
    assert.ok(listChecks().every((c) => c.state === 'pending'))
  })

  it('uses the pipeline status, so allowed failures and non-blocking manual jobs do not block', () => {
    gitlab({
      pipeline: { id: 1, status: 'success', web_url: 'https://gitlab.com/group/sub/project/-/pipelines/1' },
      jobs: [
        { name: 'lint', status: 'failed', allow_failure: true },
        { name: 'deploy', status: 'manual' },
      ],
    })
    assert.deepEqual(pipelineState(), { state: 'success', url: 'https://gitlab.com/group/sub/project/-/pipelines/1' })
  })

  it('reports an unknown pipeline status as pending', () => {
    gitlab({ pipeline: { id: 1, status: 'waiting_for_resource' } })
    assert.equal(pipelineState().state, 'pending')
  })

  it('falls back to the MR pipelines tab when the pipeline has no web_url', () => {
    gitlab({ pipeline: { id: 1, status: 'failed' } })
    assert.deepEqual(pipelineState(), {
      state: 'failure',
      url: 'https://gitlab.com/group/sub/project/-/merge_requests/7/pipelines',
    })
  })

  it('returns none without a pipeline', () => {
    gitlab({ pipeline: null })
    assert.deepEqual(pipelineState(), { state: 'none', url: null })
  })
})

describe('GitHub pipeline state', () => {
  let original

  beforeEach(() => {
    original = { ...(_deps) }
    _deps.detect = () => GITHUB_DETECT
    _deps.findPR = () => PR
  })

  afterEach(() => {
    Object.assign(_deps, original)
  })

  it('derives the state from the checks and links the checks tab', () => {
    _deps.execJSON = (file, args) => (args.includes('.check_runs')
      ? [{ name: 'a', status: 'completed', conclusion: 'success' }, { name: 'b', status: 'queued' }]
      : [])
    assert.deepEqual(pipelineState(), { state: 'pending', url: 'https://example.com/pr/42/checks' })
  })
})
