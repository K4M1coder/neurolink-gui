import { describe, it } from 'node:test'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readVersions, validateVersions } from './version.mjs'
import { syntheticGitEnv } from './git-env.mjs'

const versions = (version) => ({
  package: version,
  tauri: version,
  cargo: version,
  lock: version,
})

describe('commit version policy', () => {
  it('accepts a patch increment and a simultaneous minor increment', () => {
    assert.equal(validateVersions('0.1.0', versions('0.1.1')), null)
    assert.equal(validateVersions('0.1.0', versions('0.2.1')), null)
  })

  it('rejects missing increments, skipped increments and mismatches', () => {
    assert.match(validateVersions('0.1.0', versions('0.1.0')), /patch/)
    assert.match(validateVersions('0.1.0', versions('0.1.2')), /patch/)
    assert.match(validateVersions('0.1.0', versions('0.3.1')), /minor/)
    assert.match(validateVersions('0.1.0', { ...versions('0.1.1'), lock: '0.1.0' }), /match/)
    assert.match(validateVersions('0.1.0', versions('0.1.1-beta')), /numeric/)
  })

  it('requires explicit authorization for the major component', () => {
    assert.match(validateVersions('0.1.0', versions('1.1.1')), /authorization/)
    assert.equal(validateVersions('0.1.0', versions('1.1.1'), true), null)
    assert.match(validateVersions('0.1.0', versions('2.1.1'), true), /major/)
  })

  it('reads the staged versions rather than unstaged working-tree edits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'neurolink-version-test-'))
    try {
      const template = join(dir, 'template')
      mkdirSync(template)
      const env = syntheticGitEnv(template)
      execFileSync('git', ['init', '--quiet', dir], { env })
      mkdirSync(join(dir, 'src-tauri'))
      writeFileSync(join(dir, 'package.json'), '{"version":"0.1.1"}')
      writeFileSync(join(dir, 'src-tauri', 'tauri.conf.json'), '{"version":"0.1.1"}')
      writeFileSync(join(dir, 'src-tauri', 'Cargo.toml'), '[package]\nname = "app"\nversion = "0.1.1"\n')
      writeFileSync(join(dir, 'src-tauri', 'Cargo.lock'), '[[package]]\nname = "app"\nversion = "0.1.1"\n')
      execFileSync('git', ['add', '.'], { cwd: dir, env })
      writeFileSync(join(dir, 'package.json'), '{"version":"9.9.9"}')
      const git = (args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' })
      assert.deepEqual(readVersions(git, ':'), versions('0.1.1'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
