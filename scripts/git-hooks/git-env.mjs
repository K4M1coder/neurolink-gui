export function cleanGitEnv(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.toUpperCase().startsWith('GIT_')),
  )
}
