import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanGitEnv } from './git-env.mjs'

export const CHECKS = Object.freeze([
  'node scripts/git-hooks/check-candidate.mjs',
  'pnpm test',
  'pnpm lint',
  'pnpm sbom:test',
  'pnpm build',
  'cargo test --locked --manifest-path src-tauri/Cargo.toml',
  'node --test scripts/sbom/cargo.check.mjs',
  'pnpm exec tauri build --debug -- --locked',
])

// Only fixed repository commands belong here; refs never enter a shell.
export function runCommand(command, cwd) {
  console.log(`> ${command}`)
  const result = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { cwd, env: cleanGitEnv(), stdio: 'inherit' })
    : spawnSync('/bin/sh', ['-c', command], { cwd, env: cleanGitEnv(), stdio: 'inherit' })
  if (result.error || result.signal || result.status !== 0) {
    throw new Error(`${command} failed: ${result.error?.message || result.signal || `exit ${result.status}`}`)
  }
}

export function runChecks(cwd, run = runCommand, release = false) {
  const commands = release ? [...CHECKS, 'pnpm release:check'] : [...CHECKS]
  for (const command of commands) run(command, cwd)
  return commands
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    if (args.length > 1 || (args.length && args[0] !== '--release')) {
      throw new Error('Usage: pnpm checks [--release]')
    }
    runChecks(process.cwd(), runCommand, args[0] === '--release')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
