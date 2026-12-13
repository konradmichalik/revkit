# Contributing

## Setup

```bash
git clone git@github.com:konradmichalik/revkit.git
cd revkit
npm install
npm link   # make `revkit` available globally from this checkout
```

## Running tests

```bash
npm test                       # node --test test/**/*.test.js
node bin/revkit.js detect      # smoke test against the current repo
```

Every `src/*.js` module has a matching `test/*.test.js`. `test/skill.test.js` additionally asserts that `SKILL.md` documents every subcommand and behaviour-changing flag in the `COMMANDS` table of `src/args.js`. Add new commands/flags to both, or CI fails.

## Linting

```bash
npm run lint        # eslint .
npm run lint:fix     # eslint . --fix
```

## Commit messages

Conventional commits: `<type>: <description>` where `type` is one of `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`. One commit per logical change.

## Submitting a change

Open a pull request against `main`. Update the matching page in [docs/](docs/README.md) when a change affects a command, flag or output shape. CI runs the test suite, ESLint and the documentation check on every PR against `main`; all must pass before merge.
