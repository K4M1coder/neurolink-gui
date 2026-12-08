import { it } from 'node:test'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { syntheticGitEnv } from './git-env.mjs'

function withRepositorySentinel(run) {
  const dir = mkdtempSync(join(tmpdir(), 'neurolink-git-isolation-'))
  let verified = false
  try {
    const template = join(dir, 'template')
    mkdirSync(template)
    const env = syntheticGitEnv(template)
    delete env.NODE_TEST_CONTEXT
    execFileSync('git', ['init', '--quiet', dir], { env })
    writeFileSync(join(dir, 'sentinel'), 'synthetic data')
    execFileSync('git', ['add', 'sentinel'], { cwd: dir, env })
    const config = join(dir, '.git', 'config')
    const index = join(dir, '.git', 'index')
    const beforeConfig = readFileSync(config)
    const beforeIndex = readFileSync(index)
    try {
      return run({ dir, env, config, index })
    } finally {
      assert.deepEqual(
        { config: readFileSync(config), index: readFileSync(index) },
        { config: beforeConfig, index: beforeIndex },
        `Git isolation failed; preserved repository: ${dir}`,
      )
      verified = true
    }
  } finally {
    if (verified) rmSync(dir, { recursive: true, force: true })
    else console.error(`Git isolation could not be verified; preserved repository: ${dir}`)
  }
}

for (const variable of ['GIT_INDEX_FILE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR']) {
  it(`preserves a separate repository and its index when ${variable} is inherited`, () => {
    withRepositorySentinel(({ dir, env, index }) => {
      const value = variable === 'GIT_INDEX_FILE' ? index : variable === 'GIT_WORK_TREE' ? dir : join(dir, '.git')
      const output = execFileSync(process.execPath, ['--test', fileURLToPath(new URL('./version.check.mjs', import.meta.url))], {
        env: { ...env, [variable]: value },
        encoding: 'utf8',
      })
      assert.match(output, /reads the staged versions/)
    })
  })
}

it('reports a failed child without hiding its error when the repository is unchanged', () => {
  assert.throws(() => withRepositorySentinel(({ env }) => {
    execFileSync(process.execPath, ['-e', 'process.exit(17)'], { env, stdio: 'pipe' })
  }), { status: 17 })
})

for (const target of ['config', 'index']) {
  it(`detects and preserves synthetic ${target} changes after a child fails`, () => {
    let fixture
    try {
      assert.throws(() => withRepositorySentinel(({ dir, env, config, index }) => {
        fixture = dir
        execFileSync(process.execPath, ['-e',
          "require('node:fs').writeFileSync(process.argv[1], 'synthetic changed file'); process.exit(17)",
          target === 'config' ? config : index,
        ], { env, stdio: 'pipe' })
      }), { code: 'ERR_ASSERTION' })
      assert.equal(readFileSync(join(fixture, '.git', target), 'utf8'), 'synthetic changed file')
    } finally {
      if (fixture) rmSync(fixture, { recursive: true, force: true })
    }
  })
}

for (const action of ['resume', 'handoff']) {
  it(`agent ${action} preserves delivery metadata while refreshing Git context`, () => {
    withRepositorySentinel(({ dir, env }) => {
      const statePath = join(dir, '.agentic', 'session.json')
      mkdirSync(join(dir, '.agentic'))
      const initial = {
        goal: 'Synthetic delivery',
        phase: 'testing',
        branch: 'stale-branch',
        handoff_summary: 'previous summary',
        acceptance: ['fixture round trip'],
        domain: 'desktop-shell',
        owner: 'fixture',
        tasks: [{ id: 'verify', depends_on: ['specify'], status: 'pending' }],
        evidence: [{ command: 'synthetic check', result: 'pass' }],
        source_lots: { fixture: { tree: 'synthetic tree', blocked: ['signing'] } },
      }
      writeFileSync(statePath, JSON.stringify(initial))
      const expectedBranch = execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd: dir, env, encoding: 'utf8' }).trim()
      execFileSync(process.execPath, [
        fileURLToPath(new URL('../agents/manager.mjs', import.meta.url)),
        action, 'new synthetic summary',
      ], { cwd: dir, env: { ...env, GIT_OPTIONAL_LOCKS: '0' }, stdio: 'pipe' })
      const state = JSON.parse(readFileSync(statePath, 'utf8'))
      for (const field of ['acceptance', 'domain', 'owner', 'tasks', 'evidence', 'source_lots', 'goal', 'phase']) {
        assert.deepEqual(state[field], initial[field], `${action} lost ${field}`)
      }
      assert.equal(state.branch, expectedBranch)
      assert.equal(state.handoff_summary, action === 'handoff' ? 'new synthetic summary' : initial.handoff_summary)
    })
  })
}
