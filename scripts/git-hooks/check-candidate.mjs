import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readVersions, validateMergeVersions, validateVersions } from './version.mjs'
import { checkGitEnv } from './git-env.mjs'

export function checkCandidateVersion(root) {
  const git = (args) => execFileSync('git', args, {
    cwd: root, env: checkGitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const commit = git(['rev-list', '--parents', '-n', '1', 'HEAD']).split(/\s+/)
  const parentCount = commit.length - 1
  if (parentCount !== 1 && parentCount !== 2) {
    throw new Error(`Candidate must have exactly one or two parents; found ${parentCount}.`)
  }

  const versions = readVersions(git, 'HEAD:')
  const target = readVersions(git, 'HEAD^1:')
  const error = parentCount === 1
    ? validateVersions(target.package, versions)
    : validateMergeVersions(
      target,
      readVersions(git, 'HEAD^2:'),
      versions,
    )
  if (error) {
    throw new Error(`Candidate version policy (${target.package} -> ${versions.package}): ${error} Reconcile the proposed tree against its first parent; do not rewrite history.`)
  }
  return versions.package
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(`Candidate version valid: ${checkCandidateVersion(process.cwd())}`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
