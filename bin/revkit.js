#!/usr/bin/env node

import { json, error, SCHEMA_VERSION } from '../src/output.js'
import { detect } from '../src/platform.js'
import { findPR, MultipleMRsError } from '../src/pr.js'
import { listComments, reply, resolve, replyAndResolve } from '../src/comments.js'
import { status } from '../src/status.js'
import { listChecks, fetchCheckLog, MultipleChecksError } from '../src/checks.js'
import { rerequest } from '../src/rerequest.js'
import { whoami } from '../src/whoami.js'
import { COMMANDS, parseCommand, targetOptions } from '../src/args.js'

const [command, ...args] = process.argv.slice(2)

try {
  const { values, positionals } = Object.hasOwn(COMMANDS, command)
    ? parseCommand(command, args)
    : { values: {}, positionals: [] }
  const options = targetOptions(values)

  switch (command) {
    case 'detect':
      json(detect(options))
      break

    case 'pr':
      json(findPR(options))
      break

    case 'comments': {
      json(listComments({
        ...options,
        unresolved: values.unresolved ?? false,
        context: values.context ?? false,
        withReplies: values['with-replies'] ?? false,
        authors: values.author ?? [],
        file: values.file ?? null,
        since: values.since ?? null,
      }))
      break
    }

    case 'reply': {
      const [discussionId, ...bodyParts] = positionals
      const body = bodyParts.join(' ')
      if (!discussionId || !body) {
        error('Usage: revkit reply <discussion-id> <body> [--resolve] [--pr <n>] [--repo <owner/repo>] [--remote <name>]')
      }
      json(values.resolve ? replyAndResolve(discussionId, body, options) : reply(discussionId, body, options))
      break
    }

    case 'resolve': {
      const [discussionId, ...extra] = positionals
      if (!discussionId || extra.length) {
        error('Usage: revkit resolve <discussion-id> [--pr <n>] [--repo <owner/repo>] [--remote <name>]')
      }
      json(resolve(discussionId, options))
      break
    }

    case 'checks': {
      if (!values.log) {
        if (values.tail !== undefined || values.raw) {
          error('--tail and --raw require --log <name>')
        }
        const checks = listChecks(options)
        json(values.failed ? checks.filter((c) => c.state === 'failure') : checks)
        break
      }
      if (values.failed) {
        error('--failed cannot be combined with --log')
      }
      const tail = values.tail === undefined ? undefined : Number(values.tail)
      if (tail !== undefined && (!Number.isInteger(tail) || tail <= 0)) {
        error('--tail must be a positive integer')
      }
      json(fetchCheckLog(values.log, { ...options, tail, raw: values.raw ?? false }))
      break
    }

    case 'rerequest': {
      const reviewers = values.reviewer ?? []
      if (reviewers.length === 0) {
        error('Usage: revkit rerequest --reviewer <name> [--reviewer <name> ...] [--pr <n>]')
      }
      json(rerequest(reviewers, options))
      break
    }

    case 'status':
      json(status(options))
      break

    case 'whoami':
      json(whoami(options))
      break

    case 'help':
    case '--help':
    case '-h':
    case undefined:
      printHelp()
      break

    default:
      error(`Unknown command: ${command}\nRun 'revkit help' for usage.`)
  }
} catch (err) {
  const code = err instanceof MultipleMRsError
    ? 'multiple_merge_requests'
    : err instanceof MultipleChecksError
      ? 'multiple_checks'
      : null
  if (code) {
    process.stdout.write(JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      error: code,
      message: err.message,
      candidates: err.candidates,
    }) + '\n')
    process.exit(2)
  }
  error(err.message)
}

function printHelp() {
  const help = `revkit — Git platform CLI for review workflows

Usage:
  revkit detect                       Detect platform, owner, repo, branch
  revkit pr [--pr <n>]                Find PR/MR for current branch
  revkit comments [--unresolved] [--context] [--with-replies] [--author <name>] [--file <path>] [--since <iso>] [--pr <n>]
                                      List review comments (--context adds diffHunk; --with-replies adds the reply chain; filters AND-combined)
  revkit reply <discussion-id> <body> [--resolve] [--pr <n>]  Reply to a review thread (--resolve: also resolve it)
                                      A body starting with "-" goes after "--": revkit reply <id> -- "--flag is wrong"
  revkit resolve <discussion-id> [--pr <n>]      Resolve a review thread
  revkit checks [--failed] [--pr <n>]  List CI/CD check runs per job
  revkit checks --log <name> [--tail <n>] [--raw] [--pr <n>]  Fetch a check's failure log (bounded)
  revkit rerequest --reviewer <name> [--reviewer <name> ...] [--pr <n>]  Re-request review (GitHub)
  revkit status [--pr <n>]            Check feedback + pipeline status
  revkit whoami                       Show the authenticated account name
  revkit help                         Show this help

Target repository (available on all subcommands, highest precedence first):
  --repo <owner/repo>                 Override target repository directly
  --remote <name>                     Resolve target from this git remote's URL
  (env: REVKIT_REPO, REVKIT_REMOTE)   Same overrides via environment
  Default: origin remote

Unknown flags and flags without a value exit 1.

Fork PR example (PR lives on upstream, origin is your fork):
  revkit status --remote upstream --pr 42
  revkit comments --unresolved --repo octocat/upstream-repo --pr 42`

  process.stdout.write(help + '\n')
}
