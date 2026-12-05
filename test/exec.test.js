import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execText, execJSON, glabPaginated } from '../src/exec.js'

// Run a tiny node program that writes `out` to stdout — portable, no shell.
const print = (out) => [process.execPath, ['-e', `process.stdout.write(${JSON.stringify(out)})`]]

describe('execText', () => {
  it('returns trimmed stdout', () => {
    assert.equal(execText(...print('hello world\n')), 'hello world')
  })

  it('throws on failed command and keeps the error code', () => {
    assert.throws(
      () => execText('command_that_does_not_exist_xyz'),
      (err) => err.code === 'ENOENT'
    )
  })

  it('accepts output above the 1 MiB Node default', () => {
    const big = execText(process.execPath, ['-e', "process.stdout.write('x'.repeat(2 * 1024 * 1024))"])
    assert.equal(big.length, 2 * 1024 * 1024)
  })

  it('reports oversized output with a readable message', () => {
    assert.throws(
      () => execText(process.execPath, ['-e', "process.stdout.write('x'.repeat(4096))"], { maxBuffer: 1024 }),
      /exceeds \d+ MiB/
    )
  })

  it('passes arguments verbatim without a shell', () => {
    const marker = join(mkdtempSync(join(tmpdir(), 'revkit-')), 'pwned')
    const payload = `x; touch ${marker}; $(touch ${marker}) \`touch ${marker}\` ' "`
    const echoed = execText(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', payload])

    assert.equal(echoed, payload)
    assert.equal(existsSync(marker), false)
  })
})

describe('execJSON', () => {
  it('parses JSON output', () => {
    assert.deepEqual(execJSON(...print('{"key": "value"}')), { key: 'value' })
  })

  it('throws on invalid JSON', () => {
    assert.throws(() => execJSON(...print('not json')), /Expected JSON/)
  })

  it('merges concatenated JSON arrays printed one per page', () => {
    assert.deepEqual(execJSON(...print('[{"id":1},{"id":2}]\n[{"id":3}]\n')), [{ id: 1 }, { id: 2 }, { id: 3 }])
  })

  it('merges pages when brackets appear inside strings', () => {
    assert.deepEqual(
      execJSON(...print('[{"body":"a ][ b"}][{"body":"\\"]["}]')),
      [{ body: 'a ][ b' }, { body: '"][' }]
    )
  })

  it('throws when concatenated values are not all arrays', () => {
    assert.throws(() => execJSON(...print('{"a":1}{"b":2}')), /Expected JSON/)
  })
})

describe('glabPaginated', () => {
  it('appends the page size with ?', () => {
    assert.deepEqual(
      glabPaginated('projects/1/merge_requests/2/discussions'),
      ['api', 'projects/1/merge_requests/2/discussions?per_page=100', '--paginate']
    )
  })

  it('appends the page size with & when the endpoint has a query', () => {
    assert.deepEqual(
      glabPaginated('projects/1/merge_requests?source_branch=a&state=opened'),
      ['api', 'projects/1/merge_requests?source_branch=a&state=opened&per_page=100', '--paginate']
    )
  })
})
