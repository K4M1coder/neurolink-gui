export type InstallationRuntime =
  | { kind: 'windows_native' | 'linux_native' }
  | { kind: 'wsl'; distribution: string }

export interface InstallationSelection {
  runtime: InstallationRuntime
  node: string
  package: string
}

export interface InspectedInstallation extends InstallationSelection {
  entry: string
  name: string
  version: string
}

export type ExecutionContext =
  | { mode: 'detected' }
  | { mode: 'selected'; installation: InspectedInstallation | null }

export type InstallationOutcome =
  | ({ status: 'found' } & InspectedInstallation)
  | { status: 'missing' | 'unsupported' | 'error'; message: string }

export function installationTarget(candidate: InspectedInstallation): InspectedInstallation {
  return {
    runtime: candidate.runtime.kind === 'wsl'
      ? { kind: 'wsl', distribution: candidate.runtime.distribution }
      : { kind: candidate.runtime.kind },
    node: candidate.node, package: candidate.package, entry: candidate.entry,
    name: candidate.name, version: candidate.version,
  }
}

export function parseExecutionInstallation(value: unknown, expected: InspectedInstallation): InspectedInstallation {
  const invalid = () => { throw new Error('Selected installation could not be verified. Inspect it again.') }
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 6 ||
      !('node' in value) || value.node !== expected.node ||
      !('package' in value) || value.package !== expected.package ||
      !('entry' in value) || value.entry !== expected.entry ||
      !('name' in value) || value.name !== '@juspay/neurolink' || value.name !== expected.name ||
      !('version' in value) || value.version !== '13.20.6' || value.version !== expected.version ||
      !('runtime' in value) || typeof value.runtime !== 'object' || value.runtime === null ||
      !('kind' in value.runtime) || value.runtime.kind !== expected.runtime.kind) return invalid()
  if (expected.runtime.kind === 'wsl') {
    if (Object.keys(value.runtime).length !== 2 || !('distribution' in value.runtime) ||
        value.runtime.distribution !== expected.runtime.distribution) return invalid()
  } else if (Object.keys(value.runtime).length !== 1) return invalid()
  return installationTarget(expected)
}

const messages = new Set([
  'Invalid WSL distribution', 'Runtime is unsupported on this host',
  'Absolute runtime paths are required', 'Selected executable must be Node',
  'Installation probe exited unsuccessfully', 'Selected Node was not found',
  'Installation probe could not be started', 'Invalid installation probe response',
  'Installation path not found', 'Installation inspection failed',
  'Installation inspection is unavailable in an isolated native test profile',
  'Installation inspection worker failed',
])

export function parseInstallationOutcome(value: unknown, selected: InstallationRuntime): InstallationOutcome {
  const invalid = () => { throw new Error('Unrecognized installation inspection response. Retry inspection.') }
  if (typeof value !== 'object' || value === null) return invalid()
  if ('status' in value && (value.status === 'missing' || value.status === 'unsupported' || value.status === 'error') &&
      'message' in value && typeof value.message === 'string' && messages.has(value.message)) {
    return { status: value.status, message: value.message }
  }
  if (!('status' in value) || value.status !== 'found' ||
      !('node' in value) || typeof value.node !== 'string' || !value.node.trim() ||
      !('package' in value) || typeof value.package !== 'string' || !value.package.trim() ||
      !('entry' in value) || typeof value.entry !== 'string' || !value.entry.trim() ||
      !('name' in value) || value.name !== '@juspay/neurolink' ||
      !('version' in value) || typeof value.version !== 'string' || !value.version.trim() ||
      !('runtime' in value) || typeof value.runtime !== 'object' || value.runtime === null ||
      !('kind' in value.runtime) || value.runtime.kind !== selected.kind) return invalid()
  if (selected.kind === 'wsl' && (!('distribution' in value.runtime) ||
      value.runtime.distribution !== selected.distribution)) return invalid()
  return { status: 'found', runtime: selected, node: value.node, package: value.package,
    entry: value.entry, name: value.name, version: value.version }
}
