import { it } from 'node:test'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

for (const variable of ['GIT_INDEX_FILE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR']) {
it(`preserves a separate repository and its index when ${variable} is inherited`, () => {
  const dir = mkdtempSync(join(tmpdir(), 'neurolink-git-isolation-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !key.toUpperCase().startsWith('GIT_') && key !== 'NODE_TEST_CONTEXT'))
  try {
    execFileSync('git', ['init', '--quiet', dir], { env })
    writeFileSync(join(dir, 'sentinel'), 'synthetic data')
    execFileSync('git', ['add', 'sentinel'], { cwd: dir, env })
    const config = join(dir, '.git', 'config')
    const index = join(dir, '.git', 'index')
    const beforeConfig = readFileSync(config)
    const beforeIndex = readFileSync(index)
    const value = variable === 'GIT_INDEX_FILE' ? index : variable === 'GIT_WORK_TREE' ? dir : join(dir, '.git')
    const childEnv = { ...env, [variable]: value }
    const output = execFileSync(process.execPath, ['--test', fileURLToPath(new URL('./version.check.mjs', import.meta.url))], {
      env: childEnv,
      encoding: 'utf8',
    })
    assert.match(output, /reads the staged versions/)
    assert.deepEqual(readFileSync(config), beforeConfig)
    assert.deepEqual(readFileSync(index), beforeIndex)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
}
