import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { parseCommand, targetOptions } from '../src/args.js'

describe('parseCommand', () => {
  it('parses value, boolean and repeatable flags', () => {
    const { values } = parseCommand('comments', ['--unresolved', '--author', 'a', '--author', 'b', '--pr', '5'])
    assert.equal(values.unresolved, true)
    assert.deepEqual(values.author, ['a', 'b'])
    assert.equal(values.pr, '5')
  })

  it('accepts --flag=value', () => {
    assert.equal(parseCommand('pr', ['--pr=7']).values.pr, '7')
  })

  it('rejects an unknown flag', () => {
    assert.throws(() => parseCommand('comments', ['--unresolvd']), /Unknown option '--unresolvd'/)
  })

  it('rejects a flag that belongs to another subcommand', () => {
    assert.throws(() => parseCommand('checks', ['--unresolved']), /Unknown option/)
  })

  it('rejects a value flag without a value', () => {
    assert.throws(() => parseCommand('pr', ['--pr']), /argument missing/)
  })

  it('does not take the next flag as a value', () => {
    assert.throws(() => parseCommand('pr', ['--pr', '--repo', 'a/b']), /ambiguous/)
  })

  it('rejects positionals where none are expected', () => {
    assert.throws(() => parseCommand('status', ['oops']), /Unexpected argument/)
  })

  it('keeps reply positionals around flags', () => {
    const { values, positionals } = parseCommand('reply', ['id', 'Fixed', 'it', '--resolve', '--pr', '7'])
    assert.deepEqual(positionals, ['id', 'Fixed', 'it'])
    assert.equal(values.resolve, true)
  })

  it('takes a body starting with -- after the separator', () => {
    const { positionals } = parseCommand('reply', ['id', '--resolve', '--', '--repo is the flag you want'])
    assert.deepEqual(positionals, ['id', '--repo is the flag you want'])
  })
})

describe('targetOptions', () => {
  it('maps --repo, --remote and --pr to module options', () => {
    assert.deepEqual(targetOptions({ repo: 'o/r', remote: 'upstream', pr: '42' }), {
      repo: 'o/r',
      remote: 'upstream',
      number: '42',
    })
  })

  it('omits absent flags', () => {
    assert.deepEqual(targetOptions({}), {})
  })
})

describe('CLI flag validation', () => {
  const run = (...args) => spawnSync(process.execPath, ['bin/revkit.js', ...args], { encoding: 'utf-8' })

  for (const args of [
    ['comments', '--unresolvd'],
    ['checks', '--faild'],
    ['checks', '--tail', '20'],
    ['pr', '--pr', '--repo', 'a/b'],
  ]) {
    it(`exits 1 for: revkit ${args.join(' ')}`, () => {
      const result = run(...args)
      assert.equal(result.status, 1)
      assert.equal(result.stdout, '')
      assert.match(result.stderr, /^revkit: /)
    })
  }
})
