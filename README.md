<div align="center">

![revkit icon](https://raw.githubusercontent.com/konradmichalik/revkit/main/icon.png)

# revkit

[![Test](https://github.com/konradmichalik/revkit/actions/workflows/test.yml/badge.svg)](https://github.com/konradmichalik/revkit/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/%40konradmichalik%2Frevkit.svg)](https://www.npmjs.com/package/@konradmichalik/revkit)
[![License](https://img.shields.io/github/license/konradmichalik/revkit)](LICENSE)

</div>

AI coding assistants reviewing a PR spend tokens on every invocation figuring out platform-specific API routes, paginating raw responses, and branching between GitHub's GraphQL and GitLab's REST shapes. `revkit` moves that logic into a deterministic CLI: one command in, small normalized JSON out, identical on GitHub and GitLab.

## ✨ Features

- **Platform-agnostic**: GitHub and GitLab return identical normalized JSON shapes
- **[Structured output contract](docs/reference/output.md)**: every response carries a `schemaVersion`, JSON always on stdout, human-readable errors on stderr
- **[Full review-thread context](docs/reference/comments.md)**: filter by author/file/date, pull the diff hunk a comment is anchored to, or walk an entire reply chain
- **[Bounded, cleaned CI logs](docs/reference/checks.md)**: a failed job's log capped and stripped of ANSI, so an agent never falls back to unbounded `gh run view --log`
- **[The review loop in one CLI](docs/usage.md#work-through-review-feedback)**: find the PR, reply to and resolve threads, re-request reviewers, confirm readiness
- **[Fork-aware targeting](docs/configuration.md)**: every subcommand can resolve a non-origin repository, for PRs that live upstream
- **[Ships as an agent skill](docs/usage.md#use-revkit-from-an-agent)**: a `SKILL.md` included in the npm package teaches an agent when to reach for revkit instead of raw API calls

## 🔥 Installation

```bash
npm install -g @konradmichalik/revkit
```

> [!IMPORTANT]
> Requires [`gh`](https://cli.github.com/) (GitHub) or [`glab`](https://gitlab.com/gitlab-org/cli) (GitLab), installed and authenticated. Node >= 22.

## 🚀 Quick start

```bash
revkit comments --unresolved
```

That prints every unresolved review thread on the PR for your current branch, as JSON. Platform, PR and repository are all auto-detected from the git remote.

## 📚 Documentation

| Chapter | What's inside |
| --- | --- |
| [Usage](docs/usage.md) | Work through review feedback, find out why a check failed, fork PRs, use revkit from an agent |
| [Configuration](docs/configuration.md) | `--repo`, `--remote`, `REVKIT_REPO` and `REVKIT_REMOTE` |
| [Reference](docs/reference.md) | Every command with flags and output, the output contract and exit codes |

## 🧑‍💻 Contributing

Please have a look at [`CONTRIBUTING.md`](CONTRIBUTING.md).

## ⭐ License

This project is licensed under [MIT](LICENSE).
