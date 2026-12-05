import { parseArgs } from 'node:util'

const TARGET = {
  repo: { type: 'string' },
  remote: { type: 'string' },
}

const PR = { pr: { type: 'string' } }

// The complete flag surface per subcommand. Anything not listed here is
// rejected, so a typo like --unresolvd fails loudly instead of silently
// returning the unfiltered result. test/skill.test.js reads this table to keep
// SKILL.md in sync.
export const COMMANDS = {
  detect: { options: { ...TARGET } },
  pr: { options: { ...TARGET, ...PR } },
  comments: {
    options: {
      ...TARGET,
      ...PR,
      unresolved: { type: 'boolean' },
      context: { type: 'boolean' },
      'with-replies': { type: 'boolean' },
      author: { type: 'string', multiple: true },
      file: { type: 'string' },
      since: { type: 'string' },
    },
  },
  reply: { options: { ...TARGET, ...PR, resolve: { type: 'boolean' } }, positionals: true },
  resolve: { options: { ...TARGET, ...PR }, positionals: true },
  checks: {
    options: {
      ...TARGET,
      ...PR,
      failed: { type: 'boolean' },
      log: { type: 'string' },
      tail: { type: 'string' },
      raw: { type: 'boolean' },
    },
  },
  rerequest: { options: { ...TARGET, ...PR, reviewer: { type: 'string', multiple: true } } },
  status: { options: { ...TARGET, ...PR } },
  whoami: { options: { ...TARGET } },
}

// Parse argv for one subcommand. Throws on unknown flags, missing values and
// unexpected positionals. A positional that starts with "-" (e.g. a reply body)
// goes after a "--" separator.
export function parseCommand(command, args) {
  const spec = COMMANDS[command]
  const { values, positionals } = parseArgs({
    args,
    options: spec.options,
    allowPositionals: spec.positionals === true,
    strict: true,
  })
  return { values, positionals }
}

// --repo / --remote / --pr as the options object every module accepts.
export function targetOptions(values) {
  return {
    ...(values.repo ? { repo: values.repo } : {}),
    ...(values.remote ? { remote: values.remote } : {}),
    ...(values.pr ? { number: values.pr } : {}),
  }
}
