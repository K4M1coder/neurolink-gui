import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { inspectAccountStore, parseAccountStore } from './account-store'
import type { ExecutionContext, InspectedInstallation } from './installation'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const installation: InspectedInstallation = {
  runtime: { kind: 'windows_native' }, node: 'C:\\node\\node.exe',
  package: 'C:\\sdk', entry: 'C:\\sdk\\cli.js', name: '@juspay/neurolink', version: '13.20.6',
}
const context: ExecutionContext = { mode: 'selected', installation }
const snapshot = {
  status: 'found', path: 'C:\\home\\.neurolink\\tokens.json', schemaVersion: '2.0',
  encoding: 'utf8-obfuscation',
  rows: [
    { key: 'openai:工作', hasAccessToken: true, disabled: null, expiresAt: 9e20 },
    { key: 'anthropic:work', hasAccessToken: false, disabled: false, expiresAt: null },
  ],
}

beforeEach(() => { vi.mocked(invoke).mockReset() })

describe('read-only account-store contract', () => {
  it('retains only exact stored metadata, including unreported flags and out-of-Date-range expiry', () => {
    for (const encoding of ['plain-json', 'utf8-obfuscation', 'legacy-obfuscation']) {
      expect(parseAccountStore({ ...snapshot, encoding })).toEqual({ ...snapshot, encoding })
    }
    expect(parseAccountStore({ status: 'missing', path: snapshot.path })).toEqual({
      status: 'missing', path: snapshot.path,
    })
    expect(parseAccountStore({ ...snapshot, rows: [] })).toEqual({ ...snapshot, rows: [] })
  })

  it('rejects secret-bearing, partial, malformed, duplicate and oversized responses privately', () => {
    const secret: string = 'synthetic-private-value'
    const invalid = [
      null, [], { ...snapshot, token: secret }, { ...snapshot, source: secret },
      { status: 'missing', path: snapshot.path, rows: [] },
      { ...snapshot, schemaVersion: '3.0' }, { ...snapshot, encoding: 'encryption' },
      { ...snapshot, path: '' }, { ...snapshot, path: 'x'.repeat(8193) },
      { ...snapshot, rows: [{ ...snapshot.rows[0], refreshToken: secret }] },
      { ...snapshot, rows: [{ key: 'openai', hasAccessToken: true }] },
      { ...snapshot, rows: [{ ...snapshot.rows[0], disabled: 'false' }] },
      { ...snapshot, rows: [{ ...snapshot.rows[0], expiresAt: Infinity }] },
      { ...snapshot, rows: [{ ...snapshot.rows[0], hasAccessToken: 'yes' }] },
      { ...snapshot, rows: [{ ...snapshot.rows[0], key: '\0' }] },
      { ...snapshot, rows: [snapshot.rows[0], snapshot.rows[0]] },
      { ...snapshot, rows: Array.from({ length: 4097 }, (_, i) => ({ ...snapshot.rows[0], key: `key${i}` })) },
    ]
    for (const value of invalid) {
      expect(() => parseAccountStore(value)).toThrow('Unrecognized account-store response')
      try { parseAccountStore(value) } catch (error) { expect(String(error)).not.toContain(secret) }
    }
  })

  it('requires selected supported context, projects six fields and never falls back to SDK account listing', async () => {
    const unavailable: ExecutionContext[] = [
      { mode: 'detected' }, { mode: 'selected', installation: null },
      { mode: 'selected', installation: { ...installation, version: '13.20.2' } },
    ]
    for (const value of unavailable) {
      await expect(inspectAccountStore(value, null)).rejects.toThrow('Select and activate NeuroLink 13.20.6')
    }
    expect(invoke).not.toHaveBeenCalled()
    vi.mocked(invoke).mockResolvedValue(snapshot)
    const candidate = { ...installation, status: 'found', privateExtra: 'synthetic-private-value' }
    await expect(inspectAccountStore({ mode: 'selected', installation: candidate }, null)).resolves.toEqual(snapshot)
    expect(invoke).toHaveBeenCalledExactlyOnceWith('inspect_account_store', {
      request: { installation, file: null },
    })
    vi.mocked(invoke).mockResolvedValue({ status: 'missing', path: snapshot.path })
    await expect(inspectAccountStore(context, 'C:\\custom\\tokens.json')).resolves.toEqual({
      status: 'missing', path: snapshot.path,
    })
    expect(invoke).toHaveBeenLastCalledWith('inspect_account_store', {
      request: { installation, file: 'C:\\custom\\tokens.json' },
    })
    vi.mocked(invoke).mockRejectedValue(new Error('synthetic-private-value'))
    await expect(inspectAccountStore(context, null)).rejects.toThrow('Account-store inspection failed')
    await expect(inspectAccountStore(context, null)).rejects.not.toThrow('synthetic-private-value')
  })
})
