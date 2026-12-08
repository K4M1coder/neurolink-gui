import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const root = resolve(import.meta.dirname, '../..')

test('standalone Cargo builds generate and restore both SBOMs and fail without Syft', { timeout: 1_200_000 }, () => {
  const target = mkdtempSync(join(root, 'src-tauri', 'target', 'sbom-test-'))
  try {
    const build = env => spawnSync('cargo', [
      'build', '--locked', '--manifest-path', join(root, 'src-tauri', 'Cargo.toml'),
    ], {
      cwd: root,
      env: { ...process.env, ...env, CARGO_TARGET_DIR: target },
      encoding: 'utf8',
      timeout: 1_100_000,
      maxBuffer: 16 * 1024 * 1024,
    })
    const result = build({})
    assert.equal(result.status, 0, result.stderr)
    const matches = name => globSync('**/sbom/' + name, { cwd: target }).map(path => join(target, path))
    for (const name of ['javascript.cdx.json', 'rust.cdx.json']) {
      const files = matches(name)
      assert.equal(files.length, 1, `expected one ${name}`)
      assert.equal(JSON.parse(readFileSync(files[0], 'utf8')).bomFormat, 'CycloneDX')
      rmSync(files[0])
    }

    const rebuild = build({})
    assert.equal(rebuild.status, 0, rebuild.stderr)
    for (const name of ['javascript.cdx.json', 'rust.cdx.json']) {
      assert.equal(matches(name).length, 1, `${name} was not restored`)
    }

    const failure = build({ SYFT_BINARY: join(target, 'missing-syft') })
    assert.notEqual(failure.status, 0)
    assert.match(failure.stderr, /SBOM generation failed/i)
    for (const name of ['javascript.cdx.json', 'rust.cdx.json']) {
      assert.equal(matches(name).length, 0, `${name} remained after a failed generation`)
    }
  } finally {
    rmSync(target, { recursive: true, force: true })
  }
})
