import { readdirSync } from 'node:fs'
import { join } from 'node:path'

export function cleanGitEnv(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.toUpperCase().startsWith('GIT_')),
  )
}

export function syntheticGitEnv(template, env = process.env) {
  if (!template || readdirSync(template).length !== 0) {
    throw new Error('Synthetic Git template must be an existing empty directory.')
  }
  return {
    ...cleanGitEnv(env),
    NEUROLINK_SYNTHETIC_GIT_TEMPLATE: template,
    GIT_CONFIG_GLOBAL: join(template, 'global-config'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TEMPLATE_DIR: template,
  }
}

export function checkGitEnv(env = process.env) {
  return env.NEUROLINK_SYNTHETIC_GIT_TEMPLATE
    ? syntheticGitEnv(env.NEUROLINK_SYNTHETIC_GIT_TEMPLATE, env)
    : cleanGitEnv(env)
}
