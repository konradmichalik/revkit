# Usage

Work through a pull request's review feedback and CI from the command line or from an agent.

## Work through review feedback

1. List the open threads on the PR for your current branch:

    ```bash
    revkit comments --unresolved --with-replies
    ```

1. Address each thread, then reply and resolve it in one call:

    ```bash
    revkit reply PRRT_kwDOA1b2Cc5xYzAB "Fixed in a1b2c3d" --resolve
    ```

1. Ask bot reviewers to look again after pushing the fix:

    ```bash
    revkit rerequest --reviewer coderabbitai
    ```

1. Confirm the PR is ready:

    ```bash
    revkit status
    ```

The loop is done when `status` reports `ready: true`: every thread resolved and the pipeline green. Flags and output: [Review comments](reference/comments.md), [Review commands](reference/review.md).

## Find out why a check failed

1. List the failing checks:

    ```bash
    revkit checks --failed
    ```

1. Fetch the bounded log of one of them by name:

    ```bash
    revkit checks --log "Test Suite"
    ```

You get the last 100 lines, stripped of ANSI escapes and timestamps. Options: [CI checks](reference/checks.md).

## Work on a PR in a fork

When the PR lives on the upstream repository but `origin` points at your fork:

1. Point revkit at the upstream remote and the PR number:

    ```bash
    revkit status --remote upstream --pr 42
    ```

All other ways to set the target: [Configuration](configuration.md).

## Use revkit from an agent

revkit ships a [`SKILL.md`](../SKILL.md) in its npm package: a self-contained instruction file that tells an agent when to prefer revkit over raw `gh`/`glab` calls, how to read the exit codes and how to target fork PRs.

1. Copy it into the project's Claude Code skills:

    ```bash
    mkdir -p .claude/skills/revkit
    cp "$(npm root -g)/@konradmichalik/revkit/SKILL.md" .claude/skills/revkit/SKILL.md
    ```

    With a local instead of a global install, resolve the path first:

    ```bash
    node -e "console.log(require.resolve('@konradmichalik/revkit/SKILL.md'))"
    ```

1. For assistants without a skills mechanism, put the contents of `SKILL.md` into the system prompt or tool configuration. It is plain Markdown without Claude-specific syntax.

`test/skill.test.js` fails when a subcommand or behaviour-changing flag in `bin/revkit.js` is missing from `SKILL.md`, so the file does not drift from the CLI.
