import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const root = resolve(import.meta.dirname, '../..')
const generator = join(root, 'scripts/sbom/generate.mjs')

test('generates CycloneDX inventories for both lockfiles', () => {
  const output = mkdtempSync(join(tmpdir(), 'neurolink-sbom-test-'))
  try {
    const result = spawnSync(process.execPath, [generator, output], {
      cwd: root,
      env: process.env,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
    for (const [file, type, names] of [
      ['javascript.cdx.json', 'npm', ['react', 'react-dom', 'vite']],
      ['rust.cdx.json', 'cargo', ['serde', 'tauri', 'uuid']],
    ]) {
      const bom = JSON.parse(readFileSync(join(output, file), 'utf8'))
      assert.equal(bom.bomFormat, 'CycloneDX')
      assert.match(bom.specVersion, /^1\.[4-6]$/)
      assert.ok(bom.components.length > 10)
      for (const name of names) {
        assert.ok(bom.components.some(component =>
          component.name === name && component.version && component.purl?.startsWith(`pkg:${type}/`),
        ), `missing ${type} component ${name}`)
      }
    }
    const javascript = JSON.parse(readFileSync(join(output, 'javascript.cdx.json'), 'utf8'))
    const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8').replace(/\r\n/g, '\n')
    const packageSection = lock.split('\npackages:\n')[1]?.split('\nsnapshots:\n')[0]
    assert.ok(packageSection, 'pnpm packages section not found')
    const entries = [...packageSection.matchAll(/^  (?:'([^']+)'|([^:\s]+)):\s*$/gm)]
      .map(match => match[1] || match[2])
    assert.ok(entries.length > 10)
    const jsPackages = new Set(javascript.components.map(component => `${component.name}@${component.version}`))
    for (const entry of entries) assert.ok(jsPackages.has(entry), `missing pnpm package ${entry}`)

    const rust = JSON.parse(readFileSync(join(output, 'rust.cdx.json'), 'utf8'))
    const rustLock = readFileSync(join(root, 'src-tauri/Cargo.lock'), 'utf8').replace(/\r\n/g, '\n')
    const rustPackages = new Set(rust.components.map(component => `${component.name}@${component.version}`))
    const blocks = rustLock.split('[[package]]').slice(1)
    assert.ok(blocks.length > 10)
    for (const block of blocks) {
      const name = block.match(/^name = "([^"]+)"$/m)?.[1]
      const version = block.match(/^version = "([^"]+)"$/m)?.[1]
      assert.ok(name && version && rustPackages.has(`${name}@${version}`), `missing Cargo package ${name}@${version}`)
    }
  } finally {
    rmSync(output, { recursive: true, force: true })
  }
})

test('a missing generator fails visibly and cannot leave stale SBOMs', () => {
  const output = mkdtempSync(join(tmpdir(), 'neurolink-sbom-test-'))
  try {
    writeFileSync(join(output, 'javascript.cdx.json'), 'stale')
    writeFileSync(join(output, 'rust.cdx.json'), 'stale')
    const result = spawnSync(process.execPath, [generator, output], {
      cwd: root,
      env: { ...process.env, SYFT_BINARY: join(output, 'missing-syft') },
      encoding: 'utf8',
    })

    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /SBOM.*failed/i)
    assert.throws(() => readFileSync(join(output, 'javascript.cdx.json')))
    assert.throws(() => readFileSync(join(output, 'rust.cdx.json')))
  } finally {
    rmSync(output, { recursive: true, force: true })
  }
})

test('direct Vite builds generate both SBOMs and fail when Syft is unavailable', () => {
  const output = mkdtempSync(join(tmpdir(), 'neurolink-vite-sbom-test-'))
  const vite = join(root, 'node_modules/vite/bin/vite.js')
  try {
    const build = env => spawnSync(process.execPath, [vite, 'build', '--outDir', output, '--emptyOutDir'], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
    const result = build(process.env)
    assert.equal(result.status, 0, result.stderr)
    for (const file of ['javascript.cdx.json', 'rust.cdx.json']) {
      const bom = JSON.parse(readFileSync(join(output, 'sbom', file), 'utf8'))
      assert.equal(bom.bomFormat, 'CycloneDX')
    }
    const failure = build({ ...process.env, SYFT_BINARY: join(output, 'missing-syft') })
    assert.notEqual(failure.status, 0)
    assert.match(failure.stderr, /SBOM.*failed/i)
    for (const file of ['javascript.cdx.json', 'rust.cdx.json']) {
      assert.throws(() => readFileSync(join(output, 'sbom', file)))
    }
  } finally {
    rmSync(output, { recursive: true, force: true })
  }
})
