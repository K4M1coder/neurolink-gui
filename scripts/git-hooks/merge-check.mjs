import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCommand } from './project-checks.mjs'
import { cleanGitEnv } from './git-env.mjs'

function git(cwd, args, input) {
  try {
    return execFileSync('git', args, {
      cwd, input, env: cleanGitEnv(), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 10 * 1024 * 1024,
    }).trim()
  } catch (error) {
    throw new Error(`git ${args[0]} failed: ${error.stderr?.toString().trim() || error.stdout?.toString().trim() || error.message}`, { cause: error })
  }
}

function validateCandidate(cwd, release) {
  const install = 'pnpm install --frozen-lockfile'
  const checks = release ? 'pnpm checks:release' : 'pnpm checks'
  runCommand(install, cwd)
  runCommand(checks, cwd)
  return [install, checks]
}

export function checkMerge({ root, target, source, release = false, validate = (cwd) => validateCandidate(cwd, release) }) {
  root = git(root, ['rev-parse', '--show-toplevel'])
  if (git(root, ['--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=normal'])) {
    throw new Error('merge:check requires a clean working tree and index; commit or preserve your work first.')
  }
  const resolveCommit = (ref) => git(root, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`])
  const targetSha = resolveCommit(target)
  const sourceSha = resolveCommit(source)
  if (targetSha === sourceSha) {
    throw new Error('Target and source are the same commit; no two-parent merge candidate exists.')
  }
  const tree = git(root, ['merge-tree', '--write-tree', targetSha, sourceSha]).split('\n')[0]
  const candidate = git(root, ['commit-tree', '-S', tree, '-p', targetSha, '-p', sourceSha],
    `Merge validation candidate\n\nTarget: ${targetSha}\nSource: ${sourceSha}\n`)
  const report = { target: targetSha, source: sourceSha, candidate, tree }
  console.log(`merge:check candidate ${JSON.stringify(report)}`)

  const scratch = mkdtempSync(join(tmpdir(), 'neurolink-merge-check-'))
  try {
    git(scratch, ['init', '--quiet'])
    git(scratch, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--', root, candidate])
    git(scratch, ['checkout', '--quiet', '--detach', candidate])
    report.commands = validate(scratch)
    const changed = git(scratch, ['status', '--porcelain=v1', '--untracked-files=normal'])
    if (git(scratch, ['rev-parse', 'HEAD']) !== candidate || changed) {
      throw new Error(`Candidate content or HEAD changed during checks; evidence is invalid.${changed ? `\n${changed}` : ''}`)
    }
    if (resolveCommit(target) !== targetSha || resolveCommit(source) !== sourceSha) {
      throw new Error('Input refs changed during checks; rerun merge:check.')
    }
    return report
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [target, source, ...extra] = process.argv.slice(2)
    if (!target || !source || extra.length > 1 || (extra.length && extra[0] !== '--release')) {
      throw new Error('Usage: pnpm merge:check <target> <source> [--release]')
    }
    console.log(JSON.stringify(checkMerge({ root: process.cwd(), target, source, release: extra[0] === '--release' }), null, 2))
  } catch (error) {
    console.error(`merge:check: ${error.message}`)
    process.exitCode = 1
  }
}
