function parseVersion(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) return null
  const parts = value.split('.').map(Number)
  return parts.every(Number.isSafeInteger) ? parts : null
}

export function validateVersions(previous, versions, allowMajor = false) {
  const values = Object.values(versions)
  if (!parseVersion(previous) || values.length !== 4 || values.some((value) => !parseVersion(value))) {
    return 'Versions must be numeric x.y.z values.'
  }
  if (values.some((value) => value !== values[0])) return 'Application versions must match in all four files.'
  const [oldMajor, oldMinor, oldPatch] = parseVersion(previous)
  const [major, minor, patch] = parseVersion(values[0])
  if (patch !== oldPatch + 1) return 'The patch component must increase by one for every commit.'
  if (minor !== oldMinor && minor !== oldMinor + 1) return 'The minor component must stay the same or increase by one.'
  if (major !== oldMajor) {
    if (!allowMajor) return 'A major component change requires explicit owner authorization.'
    if (major !== oldMajor + 1) return 'The major component must increase by one.'
  }
  return null
}

export function readVersions(git, ref) {
  const show = (path) => git(['show', `${ref}${path}`])
  const cargo = show('src-tauri/Cargo.toml').match(/^\[package\]\s*\n(?:(?!\[)[^\n]*\n)*?version\s*=\s*"([^"]+)"/m)?.[1]
  const lock = show('src-tauri/Cargo.lock').match(/^\[\[package\]\]\s*\nname = "app"\s*\nversion = "([^"]+)"/m)?.[1]
  return {
    package: JSON.parse(show('package.json')).version,
    tauri: JSON.parse(show('src-tauri/tauri.conf.json')).version,
    cargo,
    lock,
  }
}
