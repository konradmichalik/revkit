# Reference

Every revkit command, its flags and its JSON output.

| Command | Result | Page |
| --- | --- | --- |
| `revkit detect` | Platform, owner, repository, branch and remote | [Review commands](reference/review.md#revkit-detect) |
| `revkit whoami` | The authenticated account name | [Review commands](reference/review.md#revkit-whoami) |
| `revkit pr` | The PR/MR for the current branch | [Review commands](reference/review.md#revkit-pr) |
| `revkit comments` | Review threads, with filters, diff context and reply chains | [Review comments](reference/comments.md#revkit-comments) |
| `revkit reply` | Reply to a thread, optionally resolving it | [Review comments](reference/comments.md#revkit-reply-and-revkit-resolve) |
| `revkit resolve` | Resolve a thread | [Review comments](reference/comments.md#revkit-reply-and-revkit-resolve) |
| `revkit checks` | CI/CD check runs, or the bounded log of one job | [CI checks](reference/checks.md) |
| `revkit rerequest` | Re-request a review (GitHub) | [Review commands](reference/review.md#revkit-rerequest) |
| `revkit status` | Feedback and pipeline readiness in one check | [Review commands](reference/review.md#revkit-status) |
| `revkit help` | The full command reference in the terminal | |

Every command prints JSON with a `schemaVersion` and uses the same exit codes: [Output contract](reference/output.md). Every command accepts `--repo` and `--remote`: [Configuration](configuration.md).
