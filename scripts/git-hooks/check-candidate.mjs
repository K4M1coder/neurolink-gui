import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readVersions, validateVersions } from './version.mjs'
import { checkGitEnv } from './git-env.mjs'

export function checkCandidateVersion(root) {
  const git = (args) => execFileSync('git', args, {
    cwd: root, env: checkGitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const previous = readVersions(git, 'HEAD^1:').package
  const versions = readVersions(git, 'HEAD:')
  const error = validateVersions(previous, versions)
  if (error) {
    throw new Error(`Candidate version policy (${previous} -> ${versions.package}): ${error} Reconcile the proposed tree against its first parent; do not rewrite history.`)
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
