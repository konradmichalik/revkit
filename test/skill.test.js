import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COMMANDS as COMMAND_SPECS } from '../src/args.js'

const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf-8')

// The command surface comes from the parser's option table in src/args.js, so a
// new subcommand or flag cannot ship without SKILL.md documenting it (CI guard).
const COMMANDS = Object.keys(COMMAND_SPECS)
const FLAGS = [...new Set(Object.values(COMMAND_SPECS).flatMap((spec) => Object.keys(spec.options)))]
  .map((name) => `--${name}`)

describe('SKILL.md stays in sync with the CLI', () => {
  it('documents every subcommand', () => {
    for (const cmd of COMMANDS) {
      assert.ok(skill.includes(`revkit ${cmd}`), `SKILL.md is missing "revkit ${cmd}"`)
    }
  })

  it('documents every behaviour-changing flag', () => {
    for (const flag of FLAGS) {
      assert.ok(skill.includes(flag), `SKILL.md is missing flag "${flag}"`)
    }
  })

  it('documents the schemaVersion envelope', () => {
    assert.match(skill, /schemaVersion/, 'SKILL.md must document the schemaVersion field')
    assert.match(skill, /items/, 'SKILL.md must document the list-envelope items key')
  })

  it('does not advertise shipped features as planned', () => {
    assert.doesNotMatch(skill, /Planned commands/i, 'shipped features must not be listed as planned')
  })

  it('documents all three exit codes', () => {
    for (const code of ['0', '1', '2']) {
      assert.match(skill, new RegExp(`\\*\\*${code}\\*\\*`), `SKILL.md is missing exit code ${code}`)
    }
  })

  it('documents the fork-PR overrides', () => {
    assert.match(skill, /--repo/)
    assert.match(skill, /--remote/)
  })

  it('is shipped in the npm package', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'))
    assert.ok(pkg.files.includes('SKILL.md'), 'SKILL.md must be listed in package.json "files"')
  })
})
