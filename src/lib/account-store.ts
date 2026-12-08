import { invoke } from '@tauri-apps/api/core'
import { installationTarget, type ExecutionContext } from './installation'

export interface StoredAccount {
  key: string
  hasAccessToken: boolean
  disabled: boolean | null
  expiresAt: number | null
}

export type AccountStoreSnapshot =
  | { status: 'missing'; path: string }
  | {
    status: 'found'
    path: string
    schemaVersion: '2.0'
    encoding: 'plain-json' | 'utf8-obfuscation' | 'legacy-obfuscation'
    rows: StoredAccount[]
  }

function invalid(): never {
  throw new Error('Unrecognized account-store response. Inspect the selected source and retry.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!isRecord(value) ||
      Object.keys(value).length !== keys.length ||
      Object.keys(value).some((key) => !keys.includes(key))) return invalid()
  return value
}

function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || value.includes('\0')) return invalid()
  return value
}

function account(value: unknown): StoredAccount {
  const raw = record(value, ['key', 'hasAccessToken', 'disabled', 'expiresAt'])
  if (typeof raw.hasAccessToken !== 'boolean' ||
      (raw.disabled !== null && typeof raw.disabled !== 'boolean') ||
      (raw.expiresAt !== null && (typeof raw.expiresAt !== 'number' || !Number.isFinite(raw.expiresAt)))) return invalid()
  return {
    key: text(raw.key), hasAccessToken: raw.hasAccessToken,
    disabled: raw.disabled, expiresAt: raw.expiresAt,
  }
}

export function parseAccountStore(value: unknown): AccountStoreSnapshot {
  if (typeof value !== 'object' || value === null || !('status' in value)) return invalid()
  if (value.status === 'missing') {
    const raw = record(value, ['status', 'path'])
    return { status: 'missing', path: text(raw.path) }
  }
  const raw = record(value, ['status', 'path', 'schemaVersion', 'encoding', 'rows'])
  if (raw.status !== 'found' || raw.schemaVersion !== '2.0' ||
      (raw.encoding !== 'plain-json' && raw.encoding !== 'utf8-obfuscation' && raw.encoding !== 'legacy-obfuscation') ||
      !Array.isArray(raw.rows) || raw.rows.length > 4096) return invalid()
  const rows = raw.rows.map(account)
  if (new Set(rows.map((row) => row.key)).size !== rows.length) return invalid()
  return {
    status: 'found', path: text(raw.path), schemaVersion: raw.schemaVersion,
    encoding: raw.encoding, rows,
  }
}

export async function inspectAccountStore(
  context: ExecutionContext, file: string | null,
): Promise<AccountStoreSnapshot> {
  if (context.mode !== 'selected' || !context.installation ||
      context.installation.name !== '@juspay/neurolink' || context.installation.version !== '13.20.6') {
    throw new Error('Select and activate NeuroLink 13.20.6 before reading its account store.')
  }
  let value: unknown
  try {
    value = await invoke<unknown>('inspect_account_store', {
      request: { installation: installationTarget(context.installation), file },
    })
  } catch {
    throw new Error('Account-store inspection failed. Check the selected installation, file and permissions.')
  }
  return parseAccountStore(value)
}
