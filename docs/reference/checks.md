[Docs](../README.md) › [Reference](../reference.md) › CI checks

# CI checks

## `revkit checks`

```bash
revkit checks [--failed] [--pr <n>]
```

Lists CI/CD check runs for the PR/MR on the current branch as `{ schemaVersion, items: [{ name, state, conclusion, duration, url }] }`. `--failed` narrows the list to failing/errored checks.

`state` is normalized to `success`, `pending` or `failure`. On GitHub, `skipped` and `neutral` conclusions count as `success`. When several checks share a name (a check run and a commit status for the same context, or two workflows with an identically named job), the list keeps one entry per name with the worst state, so a failing duplicate is never hidden.

<details>
<summary>Example output for a PR with three checks</summary>

```bash
revkit checks --pr 47
```

```json
{
  "schemaVersion": 1,
  "items": [
    {
      "name": "unit-tests",
      "state": "success",
      "conclusion": null,
      "duration": 6,
      "url": "https://github.com/konradmichalik/revkit/actions/runs/47775976457/job/146483219873"
    },
    {
      "name": "eslint",
      "state": "success",
      "conclusion": null,
      "duration": 9,
      "url": "https://github.com/konradmichalik/revkit/actions/runs/47775976430/job/146483219797"
    },
    {
      "name": "CodeRabbit",
      "state": "success",
      "conclusion": "Review skipped: reviews are disabled for this base branch",
      "duration": 0,
      "url": "https://github.com/konradmichalik/revkit/runs/146478431666"
    }
  ]
}
```

</details>

## Job logs

`checks --failed` says *that* a job failed; `checks --log <name>` says *why*, with bounded, machine-readable output so an agent never falls back to unbounded `gh run view --log`.

```bash
revkit checks --log "Test Suite" [--tail <n>] [--raw] [--pr <n>]
```

Returns `{ schemaVersion, name, conclusion, url, log: { lines, truncated, totalLines } }`.

```bash
revkit checks --log "Test Suite"            # last 100 lines, cleaned
revkit checks --log "Test Suite" --tail 40  # last 40 lines
revkit checks --log "Test Suite" --raw      # keep ANSI + timestamps
```

- **GitHub**: Actions-backed check runs fetch the workflow job log via `actions/jobs/{id}/logs`. External checks (Travis, Jenkins, review apps) and commit statuses expose no logs via the API, so they return `log: null` plus the external `url` instead of erroring.
- **GitLab**: the trace of the named job in the latest MR pipeline, failing or not. An MR without a pipeline exits 1.
- **Log hygiene**: ANSI escapes and GitHub per-line timestamps are stripped by default, pure token waste for an agent; `--raw` opts out. `--tail` defaults to 100; `truncated` signals when lines were cut.
- A name shared by several jobs reuses the exit-code-2 disambiguation pattern (the deduplicated `checks` list can hide such duplicates): `{ error: "multiple_checks", candidates: [...] }` on stdout. See [Output contract](output.md#exit-codes).
