import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { after, test } from 'node:test'
import { checkMerge as checkMergeWithEnv } from './merge-check.mjs'
import { runChecks, runCommand } from './project-checks.mjs'
import { checkCandidateVersion } from './check-candidate.mjs'
import { syntheticGitEnv } from './git-env.mjs'

const fixtures = mkdtempSync(join(tmpdir(), 'neurolink-guard-tests-'))
const template = join(fixtures, 'empty-template')
mkdirSync(template)
const fixtureEnv = syntheticGitEnv(template)
const key = join(fixtures, 'signing-key')
execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', key])
after(() => rmSync(fixtures, { recursive: true, force: true }))

function checkMerge(options) {
  return checkMergeWithEnv({ ...options, callerEnv: fixtureEnv })
}

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, env: fixtureEnv, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
}

function fixture() {
  const root = mkdtempSync(join(fixtures, 'repo-'))
  git(root, 'init', '-b', 'main')
  git(root, 'config', 'user.name', 'Guard fixture')
  git(root, 'config', 'user.email', 'guard@example.invalid')
  git(root, 'config', 'gpg.format', 'ssh')
  git(root, 'config', 'user.signingkey', key)
  // Use Git's SSH signer rather than a machine-specific signing agent.
  git(root, 'config', 'gpg.ssh.program', 'ssh-keygen')
  git(root, 'config', 'commit.gpgsign', 'true')
  mkdirSync(join(root, 'src-tauri'))
  writeVersions(root, '0.1.0')
  writeFileSync(join(root, 'base.txt'), 'base\n')
  commit(root, 'base')
  git(root, 'branch', 'source')
  writeFileSync(join(root, 'target.txt'), 'target\n')
  commit(root, 'target')
  git(root, 'switch', 'source')
  writeFileSync(join(root, 'source.txt'), 'source\n')
  commit(root, 'source')
  return root
}

function writeVersions(root, version) {
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version }))
  writeFileSync(join(root, 'src-tauri', 'tauri.conf.json'), JSON.stringify({ version }))
  writeFileSync(join(root, 'src-tauri', 'Cargo.toml'), `[package]\nname = "app"\nversion = "${version}"\n`)
  writeFileSync(join(root, 'src-tauri', 'Cargo.lock'), `[[package]]\nname = "app"\nversion = "${version}"\n`)
}

function commit(root, message) {
  git(root, 'add', '.')
  git(root, 'commit', '-S', '-m', message)
}

function snapshot(root) {
  return {
    refs: git(root, 'show-ref'),
    head: git(root, 'rev-parse', 'HEAD'),
    status: git(root, 'status', '--porcelain=v1'),
    index: git(root, 'write-tree'),
  }
}

test('validates the signed combined tree in an independent detached repository without advancing refs', () => {
  const root = fixture()
  const before = snapshot(root)
  let scratch
  const report = checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) {
      scratch = cwd
      assert.notEqual(cwd, root)
      assert.equal(readFileSync(join(cwd, 'target.txt'), 'utf8').trim(), 'target')
      assert.equal(readFileSync(join(cwd, 'source.txt'), 'utf8').trim(), 'source')
      assert.equal(git(cwd, 'branch', '--show-current'), '')
      assert.notEqual(resolve(cwd, git(cwd, 'rev-parse', '--git-common-dir')), git(root, 'rev-parse', '--absolute-git-dir'))
      return ['fixture checks']
    },
  })
  assert.deepEqual(snapshot(root), before)
  assert.equal(existsSync(scratch), false)
  assert.equal(report.target, git(root, 'rev-parse', 'main'))
  assert.equal(report.source, before.head)
  assert.equal(report.tree, git(root, 'rev-parse', `${report.candidate}^{tree}`))
  const object = git(root, 'cat-file', '-p', report.candidate)
  assert.ok(object.includes(`parent ${report.target}\nparent ${report.source}\n`))
  assert.match(object, /gpgsig -----BEGIN SSH SIGNATURE-----/)
  const signers = join(root, 'allowed-signers')
  writeFileSync(signers, `guard@example.invalid ${readFileSync(`${key}.pub`, 'utf8')}`)
  git(root, '-c', `gpg.ssh.allowedSignersFile=${signers}`, 'verify-commit', report.candidate)
  assert.deepEqual(report.commands, ['fixture checks'])
})

test('a check failing only on the combined tree fails closed and cleans up', () => {
  const root = fixture()
  const before = snapshot(root)
  let scratch
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) {
      scratch = cwd
      assert.ok(existsSync(join(cwd, 'target.txt')) && existsSync(join(cwd, 'source.txt')))
      throw new Error('combined tree rejected')
    },
  }), /combined tree rejected/)
  assert.deepEqual(snapshot(root), before)
  assert.equal(existsSync(scratch), false)
})

test('observing a clean caller does not refresh or rewrite its index bytes', () => {
  const root = fixture()
  const index = resolve(root, git(root, 'rev-parse', '--git-path', 'index'))
  const before = readFileSync(index)
  const changedTime = new Date(Date.now() + 60_000)
  utimesSync(join(root, 'source.txt'), changedTime, changedTime)
  checkMerge({ root, target: 'main', source: 'source', validate() { return ['fixture checks'] } })
  assert.deepEqual(readFileSync(index), before)
})

test('conflicts fail before checks without changing the caller', () => {
  const root = fixture()
  writeFileSync(join(root, 'base.txt'), 'source edit\n')
  commit(root, 'source conflict')
  git(root, 'switch', 'main')
  writeFileSync(join(root, 'base.txt'), 'target edit\n')
  commit(root, 'target conflict')
  const before = snapshot(root)
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate() { assert.fail('must not run') },
  }), /merge-tree/)
  assert.deepEqual(snapshot(root), before)
})

test('absent dev/master and option-like refs fail without creating branches', () => {
  const root = fixture()
  const before = snapshot(root)
  for (const [target, source] of [
    ['master', 'dev'],
    ['main', '--help'],
    ['refs/heads/missing-target', 'source'],
    ['main^{tree}', 'source'],
  ]) {
    assert.throws(() => checkMerge({ root, target, source }), /rev-parse/)
  }
  assert.deepEqual(snapshot(root), before)
})

test('identical input commits cannot silently lose the second parent', () => {
  const root = fixture()
  const before = snapshot(root)
  assert.throws(() => checkMerge({ root, target: 'source', source: 'HEAD' }), /same commit/)
  assert.deepEqual(snapshot(root), before)
})

test('dirty tracked, staged and untracked files are rejected and preserved', () => {
  const root = fixture()
  for (const staged of [false, true]) {
    writeFileSync(join(root, 'source.txt'), 'uncommitted\n')
    if (staged) git(root, 'add', 'source.txt')
    const before = snapshot(root)
    assert.throws(() => checkMerge({ root, target: 'main', source: 'source' }), /clean/)
    assert.deepEqual(snapshot(root), before)
    assert.equal(readFileSync(join(root, 'source.txt'), 'utf8'), 'uncommitted\n')
  }
  commit(root, 'save fixture edits')
  writeFileSync(join(root, 'untracked.txt'), 'keep\n')
  assert.throws(() => checkMerge({ root, target: 'main', source: 'source' }), /clean/)
  assert.equal(readFileSync(join(root, 'untracked.txt'), 'utf8'), 'keep\n')
})

test('signing failure cannot fall back to an unsigned candidate', () => {
  const root = fixture()
  git(root, 'config', 'user.signingkey', join(fixtures, 'absent-key'))
  const before = snapshot(root)
  assert.throws(() => checkMerge({ root, target: 'main', source: 'source' }), /commit-tree/)
  assert.deepEqual(snapshot(root), before)
})

test('moving an input ref during checks invalidates evidence without undoing that external change', () => {
  const root = fixture()
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate() { git(root, 'branch', '-f', 'main', 'source'); return [] },
  }), /changed/)
  assert.equal(git(root, 'rev-parse', 'main'), git(root, 'rev-parse', 'source'))
})

test('tracked candidate edits, staged edits and HEAD changes invalidate success', () => {
  for (const mutation of ['working', 'index', 'head']) {
    const root = fixture()
    const before = snapshot(root)
    let scratch
    assert.throws(() => checkMerge({
      root, target: 'main', source: 'source',
      validate(cwd) {
        scratch = cwd
        if (mutation === 'head') git(cwd, 'checkout', '--detach', 'HEAD^')
        else {
          writeFileSync(join(cwd, 'base.txt'), 'mutated\n')
          if (mutation === 'index') git(cwd, 'add', 'base.txt')
        }
        return []
      },
    }), /changed/)
    assert.equal(existsSync(scratch), false)
    assert.deepEqual(snapshot(root), before)
  }
})

test('fixed full check list runs in order and fails immediately on command errors', () => {
  const expected = [
    'node scripts/git-hooks/check-candidate.mjs',
    'pnpm test', 'pnpm lint', 'pnpm sbom:test', 'pnpm build',
    'cargo test --locked --manifest-path src-tauri/Cargo.toml',
    'node --test scripts/sbom/cargo.check.mjs',
    'pnpm exec tauri build --debug -- --locked',
  ]
  const seen = []
  assert.deepEqual(runChecks(fixtures, (command, cwd) => {
    assert.equal(cwd, fixtures)
    seen.push(command)
  }), expected)
  assert.deepEqual(seen, expected)
  const release = []
  assert.deepEqual(runChecks(fixtures, command => release.push(command), true), [...expected, 'pnpm release:check'])
  assert.deepEqual(release, [...expected, 'pnpm release:check'])
  assert.throws(() => runChecks(fixtures, command => {
    if (command === 'pnpm release:check') throw new Error('release metadata missing')
  }, true), /release metadata missing/)
  const failed = []
  assert.throws(() => runChecks(fixtures, (command) => {
    failed.push(command)
    if (command === 'pnpm lint') throw new Error('lint failed')
  }), /lint failed/)
  assert.deepEqual(failed, expected.slice(0, expected.indexOf('pnpm lint') + 1))
  assert.throws(() => runCommand('neurolink-nonexistent-command', fixtures), /failed/)
})

test('CLI requires explicit target and source and exits nonzero', () => {
  const result = spawnSync(process.execPath, [resolve('scripts/git-hooks/merge-check.mjs')], { env: fixtureEnv, encoding: 'utf8' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Usage/)
})

test('candidate version checks read the committed tree rather than working files', () => {
  const root = fixture()
  writeVersions(root, '0.1.1')
  commit(root, 'source version')
  const before = snapshot(root)
  checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) {
      const original = new Map(
        ['package.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock']
          .map(file => [file, readFileSync(join(cwd, file))]),
      )
      writeVersions(cwd, '9.9.9')
      assert.equal(checkCandidateVersion(cwd), '0.1.1')
      for (const [file, content] of original) writeFileSync(join(cwd, file), content)
      return ['candidate version']
    },
  })
  assert.deepEqual(snapshot(root), before)
})

test('concurrent equal branch versions reject a new merge commit until reconciled', () => {
  const root = fixture()
  writeVersions(root, '0.1.1')
  commit(root, 'source version')
  git(root, 'switch', 'main')
  writeVersions(root, '0.1.1')
  commit(root, 'target version')
  const before = snapshot(root)
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) { checkCandidateVersion(cwd); return [] },
  }), /strictly greater/)
  assert.deepEqual(snapshot(root), before)

  git(root, 'switch', '-c', 'reconciled', 'main')
  writeFileSync(join(root, 'source.txt'), 'source\n')
  writeVersions(root, '0.1.2')
  commit(root, 'explicitly reconcile source for the new target')
  checkMerge({
    root, target: 'main', source: 'reconciled',
    validate(cwd) { assert.equal(checkCandidateVersion(cwd), '0.1.2'); return ['reconciled version'] },
  })
})

test('a source accumulated through ordinary commits may retain its newer version on a two-parent candidate', () => {
  const root = fixture()
  git(root, 'switch', 'source')
  for (const version of ['0.1.1', '0.2.2', '0.3.3']) {
    writeVersions(root, version)
    commit(root, `version ${version}`)
  }
  const before = snapshot(root)
  const report = checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) {
      assert.equal(checkCandidateVersion(cwd), '0.3.3')
      return ['source-version exception']
    },
  })
  assert.deepEqual(snapshot(root), before)
  assert.equal(git(root, 'rev-parse', `${report.candidate}^1`), report.target)
  assert.equal(git(root, 'rev-parse', `${report.candidate}^2`), report.source)
})

test('merge version comparison is numeric by component rather than lexical', () => {
  const root = fixture()
  git(root, 'switch', 'main')
  writeVersions(root, '0.9.10')
  commit(root, 'set target version for numeric ordering')
  git(root, 'switch', '-c', 'numeric-source')
  writeVersions(root, '0.9.11')
  commit(root, 'first ordinary source patch')
  writeVersions(root, '0.10.12')
  commit(root, 'increment minor and patch')
  checkMerge({
    root, target: 'main', source: 'numeric-source',
    validate(cwd) { assert.equal(checkCandidateVersion(cwd), '0.10.12'); return [] },
  })
})

test('same-version and older-source merge candidates fail closed', () => {
  for (const version of ['0.1.0', '0.0.9']) {
    const root = fixture()
    git(root, 'switch', 'source')
    writeVersions(root, version)
    writeFileSync(join(root, 'source-version.txt'), `source ${version}\n`)
    commit(root, `source version ${version}`)
    assert.throws(() => checkMerge({
      root, target: 'main', source: 'source',
      validate(cwd) { checkCandidateVersion(cwd); return [] },
    }), /strictly greater/)
  }
})

test('merge candidates reject major changes without explicit owner authorization', () => {
  const root = fixture()
  git(root, 'switch', 'source')
  writeVersions(root, '1.3.4')
  commit(root, 'unauthorized major source version')
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) { checkCandidateVersion(cwd); return [] },
  }), /major component change requires explicit owner authorization/)
})

test('mixed target, source and candidate application versions fail closed', () => {
  const target = fixture()
  git(target, 'switch', 'main')
  writeFileSync(join(target, 'src-tauri', 'Cargo.lock'), '[[package]]\nname = "app"\nversion = "0.1.1"\n')
  commit(target, 'introduce target version mismatch')
  assert.throws(() => checkMerge({
    root: target, target: 'main', source: 'source',
    validate(cwd) { checkCandidateVersion(cwd); return [] },
  }), /Application versions must match/)

  const source = fixture()
  git(source, 'switch', 'source')
  writeVersions(source, '0.3.3')
  writeFileSync(join(source, 'src-tauri', 'Cargo.lock'), '[[package]]\nname = "app"\nversion = "0.3.2"\n')
  commit(source, 'introduce source version mismatch')
  assert.throws(() => checkMerge({
    root: source, target: 'main', source: 'source',
    validate(cwd) { checkCandidateVersion(cwd); return [] },
  }), /Application versions must match/)

  const candidate = fixture()
  git(candidate, 'switch', 'main')
  writeFileSync(join(candidate, 'src-tauri', 'Cargo.lock'), '[[package]]\nname = "app"\nversion = "0.1.1"\n')
  git(candidate, 'add', '.')
  const tree = git(candidate, 'write-tree')
  const targetSha = git(candidate, 'rev-parse', 'main')
  const sourceSha = git(candidate, 'rev-parse', 'source')
  const malformed = git(candidate, 'commit-tree', tree, '-p', targetSha, '-p', sourceSha, '-m', 'mismatched candidate tree')
  git(candidate, 'switch', '--detach', malformed)
  assert.throws(() => checkCandidateVersion(candidate), /Application versions must match/)

  const sourceMismatch = fixture()
  git(sourceMismatch, 'switch', 'main')
  writeVersions(sourceMismatch, '0.1.1')
  git(sourceMismatch, 'add', '.')
  const sourceTree = git(sourceMismatch, 'write-tree')
  const targetParent = git(sourceMismatch, 'rev-parse', 'main')
  const sourceParent = git(sourceMismatch, 'rev-parse', 'source')
  const divergent = git(sourceMismatch, 'commit-tree', sourceTree, '-p', targetParent, '-p', sourceParent, '-m', 'candidate differs from source version')
  git(sourceMismatch, 'switch', '--detach', divergent)
  assert.throws(() => checkCandidateVersion(sourceMismatch), /must equal the second\/source parent/)
})

test('malformed committed version data fails closed on a merge candidate', () => {
  const root = fixture()
  git(root, 'switch', 'source')
  writeFileSync(join(root, 'package.json'), '{"version":')
  commit(root, 'malformed source manifest')
  assert.throws(() => checkMerge({
    root, target: 'main', source: 'source',
    validate(cwd) { checkCandidateVersion(cwd); return [] },
  }), /JSON|Unexpected end|position/i)
})

test('candidate checker distinguishes ordinary, root, merge and octopus parent counts', () => {
  const ordinary = fixture()
  git(ordinary, 'switch', 'main')
  writeVersions(ordinary, '0.1.1')
  commit(ordinary, 'ordinary patch increment')
  assert.equal(checkCandidateVersion(ordinary), '0.1.1')

  const root = fixture()
  const rootCommit = git(root, 'rev-list', '--max-parents=0', 'HEAD')
  git(root, 'switch', '--detach', rootCommit)
  assert.throws(() => checkCandidateVersion(root), /one or two parents/)

  const octopus = fixture()
  const first = git(octopus, 'rev-list', '--max-parents=0', 'HEAD')
  const second = git(octopus, 'rev-parse', 'main')
  const third = git(octopus, 'rev-parse', 'source')
  const tree = git(octopus, 'rev-parse', 'main^{tree}')
  const commitSha = git(octopus, 'commit-tree', tree, '-p', first, '-p', second, '-p', third, '-m', 'octopus candidate')
  git(octopus, 'switch', '--detach', commitSha)
  assert.throws(() => checkCandidateVersion(octopus), /one or two parents/)
})

test('caller global signing configuration remains available while candidate checks stay isolated', () => {
  const root = fixture()
  for (const setting of ['user.signingkey', 'gpg.format', 'gpg.ssh.program']) {
    git(root, 'config', '--unset', setting)
  }
  const profile = mkdtempSync(join(fixtures, 'caller-profile-'))
  const signingKey = key.replaceAll('\\', '/')
  writeFileSync(join(profile, '.gitconfig'), `[user]\n\tsigningKey = "${signingKey}"\n[gpg]\n\tformat = ssh\n[gpg "ssh"]\n\tprogram = ssh-keygen\n`)
  const previous = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    NEUROLINK_SYNTHETIC_GIT_TEMPLATE: process.env.NEUROLINK_SYNTHETIC_GIT_TEMPLATE,
  }
  process.env.HOME = profile
  process.env.XDG_CONFIG_HOME = join(profile, 'xdg')
  delete process.env.NEUROLINK_SYNTHETIC_GIT_TEMPLATE
  try {
    const report = checkMergeWithEnv({
      root, target: 'main', source: 'source',
      validate(cwd, env) {
        const module = pathToFileURL(resolve('scripts/git-hooks/git-env.mjs')).href
        const script = [
          `import { checkGitEnv } from ${JSON.stringify(module)}`,
          "import { spawnSync } from 'node:child_process'",
          "const env = checkGitEnv({ ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.bare', GIT_CONFIG_VALUE_0: 'true' })",
          "const global = spawnSync('git', ['config', '--global', '--get', 'user.signingkey'], { env })",
          "const local = spawnSync('git', ['rev-parse', '--is-bare-repository'], { env, encoding: 'utf8' })",
          "if (global.status !== 1 || local.status !== 0 || local.stdout.trim() !== 'false') process.exit(1)",
        ].join(';')
        const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd, env, encoding: 'utf8' })
        assert.equal(child.status, 0, `${child.stdout}\n${child.stderr}`)
        return ['isolated child profile']
      },
    })
    const signers = join(profile, 'allowed-signers')
    writeFileSync(signers, `guard@example.invalid ${readFileSync(`${key}.pub`, 'utf8')}`)
    git(root, '-c', `gpg.ssh.allowedSignersFile=${signers}`, 'verify-commit', report.candidate)
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})

for (const kind of ['global-hooks', 'template-hooks']) {
  for (const [scenario, selected] of [
    ['success', 'validates the signed combined tree in an independent detached repository without advancing refs'],
    ['failure', 'a check failing only on the combined tree fails closed and cleans up'],
  ]) {
    test(`external Git profiles and templates: ${kind}, ${scenario}`, () => {
      const sentinel = fixture()
      const config = join(sentinel, '.git', 'config')
      const index = join(sentinel, '.git', 'index')
      const before = { config: readFileSync(config), index: readFileSync(index) }
      try {
        const profile = mkdtempSync(join(fixtures, 'external-profile-'))
        const hookDir = join(profile, 'hooks')
        const template = join(profile, 'template')
        const templateHooks = join(template, 'hooks')
        const marker = join(profile, 'external-hook-ran')
        mkdirSync(hookDir)
        mkdirSync(templateHooks, { recursive: true })
        for (const directory of [hookDir, templateHooks]) {
          for (const name of ['pre-commit', 'post-checkout']) {
            const hook = join(directory, name)
            writeFileSync(hook, '#!/bin/sh\nprintf invoked >> "$EXTERNAL_HOOK_MARKER"\n')
            chmodSync(hook, 0o755)
          }
        }
        const path = (value) => value.replaceAll('\\', '/')
        writeFileSync(join(profile, '.gitconfig'), kind === 'global-hooks'
          ? `[core]\n\thooksPath = "${path(hookDir)}"\n`
          : `[init]\n\ttemplateDir = "${path(template)}"\n`)
        const env = {
          ...fixtureEnv,
          HOME: profile,
          XDG_CONFIG_HOME: join(profile, 'xdg'),
          EXTERNAL_HOOK_MARKER: marker,
        }
        delete env.NODE_TEST_CONTEXT
        const result = spawnSync(process.execPath, [
          '--test', `--test-name-pattern=^${selected}$`,
          resolve('scripts/git-hooks/merge-check.node-test.mjs'),
        ], { cwd: process.cwd(), env, encoding: 'utf8' })
        assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
        assert.ok(result.stdout.includes(`✔ ${selected}`), result.stdout)
        assert.equal(existsSync(marker), false, `${kind} ran during ${scenario}`)
      } finally {
        assert.deepEqual({ config: readFileSync(config), index: readFileSync(index) }, before)
      }
    })
  }
}

test('hook-inherited Git environment cannot touch another repository', () => {
  const sentinel = fixture()
  const config = join(sentinel, '.git', 'config')
  const index = join(sentinel, '.git', 'index')
  const refs = git(sentinel, 'show-ref')
  const before = {
    config: readFileSync(config),
    index: readFileSync(index),
    file: readFileSync(join(sentinel, 'source.txt')),
    refs,
  }
  const childEnv = {
    ...fixtureEnv,
    GIT_DIR: join(sentinel, '.git'),
    GIT_WORK_TREE: sentinel,
    GIT_COMMON_DIR: join(sentinel, '.git'),
    GIT_INDEX_FILE: index,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.bare',
    GIT_CONFIG_VALUE_0: 'true',
  }
  delete childEnv.NODE_TEST_CONTEXT
  try {
    const child = spawnSync(process.execPath, [
      '--test', '--test-name-pattern=validates the signed combined tree',
      resolve('scripts/git-hooks/merge-check.node-test.mjs'),
    ], { cwd: process.cwd(), env: childEnv, encoding: 'utf8' })
    assert.equal(child.status, 0, `${child.stdout}\n${child.stderr}`)
    assert.match(child.stdout, /✔ validates the signed combined tree/)
  } finally {
    assert.deepEqual({
      config: readFileSync(config),
      index: readFileSync(index),
      file: readFileSync(join(sentinel, 'source.txt')),
      refs: git(sentinel, 'show-ref'),
    }, before)
  }
})

test('a real pre-commit hook cannot redirect synthetic Git operations into a sentinel', () => {
  const sentinel = fixture()
  const caller = fixture()
  const hooks = join(caller, '.git', 'hooks')
  const hook = join(hooks, 'pre-commit')
  mkdirSync(hooks)
  git(caller, 'config', 'core.hooksPath', hooks)
  writeFileSync(hook, [
    '#!/bin/sh',
    'export GIT_DIR="$SENTINEL_GIT" GIT_COMMON_DIR="$SENTINEL_GIT"',
    'export GIT_WORK_TREE="$SENTINEL_WORKTREE" GIT_INDEX_FILE="$SENTINEL_INDEX"',
    'export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.bare GIT_CONFIG_VALUE_0=true',
    'unset NODE_TEST_CONTEXT',
    'echo NEUROLINK_HOOK_EXECUTED',
    '"$TEST_NODE" --test "--test-name-pattern=validates the signed combined tree" "$TEST_FILE"',
    '',
  ].join('\n'))
  chmodSync(hook, 0o755)
  const config = join(sentinel, '.git', 'config')
  const index = join(sentinel, '.git', 'index')
  const before = {
    config: readFileSync(config),
    index: readFileSync(index),
    file: readFileSync(join(sentinel, 'source.txt')),
    refs: git(sentinel, 'show-ref'),
  }
  try {
    const result = spawnSync('git', ['commit', '-S', '--allow-empty', '-m', 'exercise real hook'], {
      cwd: caller,
      env: {
        ...fixtureEnv,
        SENTINEL_GIT: join(sentinel, '.git'),
        SENTINEL_WORKTREE: sentinel,
        SENTINEL_INDEX: index,
        TEST_NODE: process.execPath,
        TEST_FILE: resolve('scripts/git-hooks/merge-check.node-test.mjs'),
      },
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
    const output = `${result.stdout}\n${result.stderr}`
    assert.match(output, /NEUROLINK_HOOK_EXECUTED/)
    assert.match(output, /✔ validates the signed combined tree/)
  } finally {
    assert.deepEqual({
      config: readFileSync(config),
      index: readFileSync(index),
      file: readFileSync(join(sentinel, 'source.txt')),
      refs: git(sentinel, 'show-ref'),
    }, before)
  }
})
