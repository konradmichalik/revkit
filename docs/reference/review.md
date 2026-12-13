[Docs](../README.md) › [Reference](../reference.md) › Review commands

# Review commands

The commands here are the scaffolding around [`comments`](comments.md) and [`checks`](checks.md): find the PR, act on its feedback, confirm it's ready, and pull reviewers back in after a fix.

## `revkit detect`

```bash
revkit detect
```

Detects the platform, repository and branch from the git remote, without looking up a PR. Returns `{ schemaVersion, platform, owner, repo, branch, remote, source, host }`. `source` is `flag`, `env` or `default`, reflecting how the target repository was resolved. See [Configuration](../configuration.md).

<details>
<summary>Example output on a feature branch</summary>

```text
$ revkit detect
```

```json
{
  "platform": "github",
  "owner": "konradmichalik",
  "repo": "revkit",
  "branch": "docs/repo-docs-standard",
  "remote": "origin",
  "source": "default",
  "host": "github.com",
  "schemaVersion": 1
}
```

</details>

## `revkit whoami`

```bash
revkit whoami
```

Returns the authenticated account name: `{ schemaVersion, user, platform }`. GitHub via `gh api user`, GitLab (including self-hosted) via `glab api user --hostname <host>`, using the same host `detect` resolves. Useful for comparing against `comments`' `author`/`replies[].author` to decide "have I already answered this thread?" without a raw `gh`/`glab` call.

## `revkit pr`

```bash
revkit pr [--pr <n>]
```

Finds the PR/MR for the current branch. Returns `{ schemaVersion, platform, number, title, url, state, author, headSha }`; `headSha` is the head commit, or `null` when the platform does not return one.

```bash
revkit pr
```

That's the open PR for the current branch, auto-detected: no `--pr` needed when there's exactly one candidate.

If the branch has more than one open PR/MR, this exits with code 2 and a `multiple_merge_requests` candidate list on stdout instead of guessing. See [Output contract](output.md#exit-codes).

<details>
<summary>Example output for a merged PR</summary>

```text
$ revkit pr --pr 47
```

```json
{
  "platform": "github",
  "number": 47,
  "title": "fix: reject unknown flags instead of ignoring them",
  "url": "https://github.com/konradmichalik/revkit/pull/47",
  "state": "MERGED",
  "author": "konradmichalik",
  "headSha": "685c6c8e9b4629bc2f87daaf1862bbfbcaece576",
  "schemaVersion": 1
}
```

</details>

## `revkit status`

```bash
revkit status [--pr <n>]
```

Folds review feedback and pipeline state into one readiness check: `{ schemaVersion, ready, pr: { number, url }, feedback: { total, resolved, unresolved }, pipeline: { state, url } }`. `ready` is `true` only when every thread is resolved and the pipeline state is `success`.

- **GitHub**: `pipeline.state` is derived from the checks (any failure wins, then pending); `pipeline.url` points to the PR's checks tab.
- **GitLab**: `pipeline.state` is the status GitLab computes for the MR's latest pipeline, so jobs with `allow_failure` and non-blocking manual jobs do not hold up readiness; `pipeline.url` is that pipeline. Unknown or in-progress statuses count as `pending`.
- Plain GitLab MR comments that cannot be resolved are reported as `resolved: true`, so they never block readiness.

```bash
revkit status
```

<details>
<summary>Example output for a PR without open threads and green checks</summary>

```text
$ revkit status --pr 47
```

```json
{
  "ready": true,
  "pr": {
    "number": 47,
    "url": "https://github.com/konradmichalik/revkit/pull/47"
  },
  "feedback": {
    "total": 0,
    "resolved": 0,
    "unresolved": 0
  },
  "pipeline": {
    "state": "success",
    "url": "https://github.com/konradmichalik/revkit/pull/47/checks"
  },
  "schemaVersion": 1
}
```

</details>

## `revkit rerequest`

```bash
revkit rerequest --reviewer <name> [--reviewer <name> ...] [--pr <n>]
```

Re-requests a review from reviewers who already reviewed the PR. Bot reviewers (e.g. CodeRabbit) need this explicit call after fixes are pushed; there is no implicit "all reviewers" default, which would spam humans who already approved.

```bash
revkit rerequest --reviewer coderabbitai --reviewer alice
```

Returns `{ schemaVersion, success, reviewers: [<login>] }` with the canonical login for each.

- Only reviewers who have **already reviewed** the PR can be re-requested; naming one who never reviewed exits 1 with a `revkit:` message.
- Bots match regardless of `[bot]` suffix: `--reviewer coderabbitai` and `--reviewer coderabbitai[bot]` are equivalent, and the canonical login is sent to GitHub either way.
- GitHub only for now. GitLab has no confirmed re-request endpoint (remove+re-add of `reviewer_ids` is unverified, and `reset_approvals` is the wrong tool), so it exits with a clear message pending [#4](https://github.com/konradmichalik/revkit/issues/4).
