# Configuration

Which repository revkit talks to. Everything else is detected from the git remote and the authenticated `gh` or `glab` CLI.

| Setting | Kind | Default |
| --- | --- | --- |
| [`--repo`](#--repo) | Flag on every subcommand | not set |
| [`--remote`](#--remote) | Flag on every subcommand | `origin` |
| [`REVKIT_REPO`](#revkit_repo) | Environment variable | not set |
| [`REVKIT_REMOTE`](#revkit_remote) | Environment variable | not set |

Precedence, highest first: the flags, then the environment variables, then the `origin` remote. Flags win as a group: `--remote` alone also ignores `REVKIT_REPO`. With nothing set, revkit targets `origin`. [`revkit detect`](reference/review.md#revkit-detect) shows the resolved target and its `source`: `flag`, `env` or `default`.

## `--repo`

Sets the target as `owner/repo` directly, without parsing a remote URL. The owner may contain slashes, for GitLab groups. Platform and host are still derived from the remote (`--remote`, `REVKIT_REMOTE` or `origin`).

```bash
revkit comments --unresolved --repo octocat/upstream-repo --pr 42
```

## `--remote`

Parses owner and repository from the URL of this git remote, SSH or HTTPS. Values outside a safe character set, or starting with `-`, are rejected.

```bash
revkit status --remote upstream --pr 42
```

## `REVKIT_REPO`

The environment form of [`--repo`](#--repo). A flag on the command line wins over it.

```bash
REVKIT_REPO=octocat/upstream-repo revkit status --pr 42
```

## `REVKIT_REMOTE`

The environment form of [`--remote`](#--remote), useful for CI jobs that always work against the same upstream.

```bash
REVKIT_REMOTE=upstream revkit status
```
