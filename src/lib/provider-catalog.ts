import { parseInstallationOutcome, type InspectedInstallation } from './installation.ts'

export interface ProviderEnvironment {
  apiKey?: string
  fallbacks?: string[]
  extraRequired?: string[]
  extraRequiredFallbacks?: Array<string | string[]>
  extraRequiredCredentialFields?: Record<string, string>
  baseURL?: string
  baseURLFallbacks?: string[]
  model?: string
  modelFallbacks?: string[]
  optional?: boolean
}

export interface ProviderContract {
  id: string
  display_name: string | null
  aliases: string[]
  source_kind: 'descriptor' | 'catalog_chat' | 'catalog_decide'
  credentials_key: string
  env_vars: ProviderEnvironment
  wire: string | null
  local_runtime: boolean
  inference_kinds: string[] | null
  credentials_resolved_externally: boolean
  notes: Record<string, string>
}

export interface ProviderCatalogSnapshot {
  source: 'verified_declarative_snapshot'
  installation: InspectedInstallation
  catalog: { package_version: string; providers: ProviderContract[] }
}

function invalid(): never {
  throw new Error('Unrecognized provider catalogue response. Inspect the selected installation and retry.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown, keys?: readonly string[]): Record<string, unknown> {
  if (!isRecord(value) ||
      (keys && Object.keys(value).some((key) => !keys.includes(key)))) return invalid()
  return value
}

function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || value.includes('\0')) return invalid()
  return value
}

function strings(value: unknown, parse = text): string[] {
  if (!Array.isArray(value) || value.length > 500) return invalid()
  return value.map(parse)
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') return invalid()
  return value
}

function environmentName(value: unknown): string {
  const name = text(value)
  if (!/^[A-Z][A-Z0-9_]*$/.test(name)) return invalid()
  return name
}

function environment(value: unknown): ProviderEnvironment {
  const singles = ['apiKey', 'baseURL', 'model'] as const
  const lists = ['fallbacks', 'extraRequired', 'baseURLFallbacks', 'modelFallbacks'] as const
  const raw = record(value, [...singles, ...lists, 'extraRequiredFallbacks', 'extraRequiredCredentialFields', 'optional'])
  const parsed: ProviderEnvironment = {}
  for (const key of singles) if (key in raw) parsed[key] = environmentName(raw[key])
  for (const key of lists) if (key in raw) parsed[key] = strings(raw[key], environmentName)
  if ('optional' in raw) parsed.optional = flag(raw.optional)
  if ('extraRequiredFallbacks' in raw) {
    if (!Array.isArray(raw.extraRequiredFallbacks) || raw.extraRequiredFallbacks.length > 500) return invalid()
    parsed.extraRequiredFallbacks = raw.extraRequiredFallbacks.map((item) => {
      if (!Array.isArray(item)) return environmentName(item)
      const names = strings(item, environmentName)
      if (names.length === 0) return invalid()
      return names
    })
  }
  if ('extraRequiredCredentialFields' in raw) {
    parsed.extraRequiredCredentialFields = Object.fromEntries(
      Object.entries(record(raw.extraRequiredCredentialFields)).map(([key, item]) => {
        const field = text(item)
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field)) return invalid()
        return [environmentName(key), field]
      }),
    )
  }
  return parsed
}

function provider(value: unknown): ProviderContract {
  const raw = record(value, ['id', 'display_name', 'aliases', 'source_kind', 'credentials_key',
    'env_vars', 'wire', 'local_runtime', 'inference_kinds', 'credentials_resolved_externally', 'notes'])
  const id = text(raw.id)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return invalid()
  if (raw.source_kind !== 'descriptor' && raw.source_kind !== 'catalog_chat' && raw.source_kind !== 'catalog_decide') return invalid()
  return {
    id, display_name: raw.display_name === null ? null : text(raw.display_name),
    aliases: strings(raw.aliases), source_kind: raw.source_kind, credentials_key: text(raw.credentials_key),
    env_vars: environment(raw.env_vars), wire: raw.wire === null ? null : text(raw.wire),
    local_runtime: flag(raw.local_runtime),
    inference_kinds: raw.inference_kinds === null ? null : strings(raw.inference_kinds),
    credentials_resolved_externally: flag(raw.credentials_resolved_externally),
    notes: Object.fromEntries(Object.entries(record(raw.notes)).map(([key, item]) => [text(key), text(item)])),
  }
}

export function parseProviderCatalog(value: unknown, selected: InspectedInstallation): ProviderCatalogSnapshot {
  const raw = record(value, ['source', 'installation', 'catalog'])
  if (raw.source !== 'verified_declarative_snapshot' || selected.version !== '13.20.6') return invalid()
  const installation = record(raw.installation, ['runtime', 'node', 'package', 'entry', 'name', 'version'])
  let outcome
  try { outcome = parseInstallationOutcome({ ...installation, status: 'found' }, selected.runtime) }
  catch { return invalid() }
  if (outcome.status !== 'found' ||
      (['node', 'package', 'entry', 'name', 'version'] as const).some((key) => outcome[key] !== selected[key])) return invalid()
  const catalog = record(raw.catalog, ['package_version', 'providers'])
  if (catalog.package_version !== '13.20.6' || !Array.isArray(catalog.providers) ||
      catalog.providers.length === 0 || catalog.providers.length > 500) return invalid()
  const providers = catalog.providers.map(provider)
  if (new Set(providers.map((item) => item.id)).size !== providers.length) return invalid()
  return { source: raw.source, installation: selected, catalog: { package_version: catalog.package_version, providers } }
}
