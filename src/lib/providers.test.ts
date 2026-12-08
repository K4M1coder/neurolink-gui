import { describe, expect, it } from 'vitest'
import { parseProviderList } from './providers'
import { parseProviderCatalog } from './provider-catalog'
import { installationTarget, parseExecutionInstallation } from './installation'

const inspected = {
  runtime: { kind: 'windows_native' as const }, node: 'C:\\selected\\node.exe',
  package: 'C:\\selected\\package', entry: 'C:\\selected\\package\\cli.js',
  name: '@juspay/neurolink', version: '13.20.6',
}
const snapshot = {
  source: 'verified_declarative_snapshot', installation: inspected,
  catalog: { package_version: '13.20.6', providers: [{
    id: 'synthetic', display_name: null, aliases: ['fixture'],
    source_kind: 'descriptor', credentials_key: 'synthetic',
    env_vars: { extraRequiredFallbacks: ['FIXTURE_FILE', ['FIXTURE_EMAIL', 'FIXTURE_KEY']],
      extraRequiredCredentialFields: { CLOUDFLARE_ACCOUNT_ID: 'accountId' } },
    wire: null, local_runtime: false, inference_kinds: null,
    credentials_resolved_externally: false, notes: {},
  }] },
}

describe('selected execution installation boundary', () => {
  it('strips outcome-only fields from activation requests and verifies exact canonical identity', () => {
    const outcome = { ...inspected, status: 'found', ignored: 'fixture-private' }
    expect(installationTarget(outcome)).toEqual(inspected)
    expect(parseExecutionInstallation({ ...inspected }, outcome)).toEqual(inspected)
    const wsl = { ...inspected, runtime: { kind: 'wsl' as const, distribution: 'Selected WSL' } }
    expect(parseExecutionInstallation(wsl, wsl)).toEqual(wsl)
    expect(() => parseExecutionInstallation({
      ...wsl, runtime: { kind: 'wsl', distribution: 'fixture-private' },
    }, wsl)).toThrow('Selected installation could not be verified')
  })

  it('rejects changed, unsupported and secret-bearing activation responses with fixed errors', () => {
    for (const response of [
      null, [], { ...inspected, node: 'fixture-private' },
      { ...inspected, entry: 'fixture-private' }, { ...inspected, version: '99.0.0' },
      { ...inspected, name: 'fixture-private' }, { ...inspected, status: 'fixture-private' },
      { ...inspected, runtime: { kind: 'windows_native', extra: 'fixture-private' } },
    ]) {
      expect(() => parseExecutionInstallation(response, inspected))
        .toThrow('Selected installation could not be verified. Inspect it again.')
    }
    const unsupported = { ...inspected, version: '99.0.0' }
    expect(() => parseExecutionInstallation(unsupported, unsupported))
      .toThrow('Selected installation could not be verified')
  })
})

describe('selected declarative provider catalogue', () => {
  it('preserves identity and grouped environment alternatives without inventing connection status', () => {
    const parsed = parseProviderCatalog(snapshot, inspected)
    expect(parsed.catalog.providers[0].env_vars.extraRequiredFallbacks).toEqual([
      'FIXTURE_FILE', ['FIXTURE_EMAIL', 'FIXTURE_KEY'],
    ])
    expect(parsed.installation).toEqual(inspected)
    expect(parsed.catalog.providers[0].env_vars.extraRequiredCredentialFields).toEqual({
      CLOUDFLARE_ACCOUNT_ID: 'accountId',
    })
    expect(parsed.catalog.providers[0]).not.toHaveProperty('connected')
  })

  it('refuses a different installation, SDK version or source marker', () => {
    for (const changed of [
      { source: 'unverified' },
      { installation: { ...inspected, node: 'C:\\other\\node.exe' } },
      { installation: { ...inspected, runtime: { kind: 'wsl', distribution: 'Other' } } },
      { catalog: { ...snapshot.catalog, package_version: '99.0.0' } },
    ]) expect(() => parseProviderCatalog({ ...snapshot, ...changed }, inspected))
      .toThrow('Unrecognized provider catalogue response')
  })

  it('rejects duplicates, secret-bearing unknown fields and malformed grouped requirements privately', () => {
    const provider = snapshot.catalog.providers[0]
    for (const providers of [
      [provider, provider],
      [{ ...provider, ['api_key']: 'fixture-private' }],
      [{ ...provider, env_vars: { extraRequiredFallbacks: [['fixture-private']] } }],
      [{ ...provider, env_vars: { ['apiKey']: 'fixture-private' } }],
      [{ ...provider, local_runtime: 'fixture-private' }],
    ]) {
      let error = ''
      try { parseProviderCatalog({ ...snapshot, catalog: { ...snapshot.catalog, providers } }, inspected) }
      catch (caught) { error = String(caught) }
      expect(error).toContain('Unrecognized provider catalogue response')
      expect(error).not.toContain('fixture-private')
    }
  })
})

describe('installed NeuroLink provider discovery', () => {
  it('extracts provider identifiers and names from the installed CLI list format', () => {
    const output = [
      'NeuroLink Supported AI Providers',
      '╭─────────────────────────────────────────────────────────────╮',
      '│                   🟡 Google AI Studio         │',
      '├─────────────────────────────────────────────────────────────┤',
      '│ Setup: neurolink setup --provider google-ai            │',
      '╰─────────────────────────────────────────────────────────────╯',
      '╭─────────────────────────────────────────────────────────────╮',
      '│                   🔵 OpenAI                   │',
      '├─────────────────────────────────────────────────────────────┤',
      '│ Setup: neurolink setup --provider openai               │',
      '╰─────────────────────────────────────────────────────────────╯',
      'Quick Start Recommendations:',
      '• neurolink setup --provider google-ai',
    ].join('\n')

    expect(parseProviderList(output)).toEqual([
      { id: 'google-ai', name: 'Google AI Studio' },
      { id: 'openai', name: 'OpenAI' },
    ])
  })

  it('recognizes an empty list without mistaking a command failure for one', () => {
    expect(parseProviderList('NeuroLink Supported AI Providers\n\nQuick Start Recommendations:')).toEqual([])
    expect(() => parseProviderList('Error: unsupported option --list')).toThrow('Unrecognized provider list')
  })

  it('rejects malformed or duplicate provider entries', () => {
    expect(() => parseProviderList('NeuroLink Supported AI Providers\n│ Setup: neurolink setup --provider openai │')).toThrow()
    expect(() => parseProviderList('NeuroLink Supported AI Providers\n│ Setup: unexpected format │\nQuick Start Recommendations:')).toThrow()
    const duplicated = 'NeuroLink Supported AI Providers\n│ OpenAI │\n│ Setup: neurolink setup --provider openai │\n│ OpenAI │\n│ Setup: neurolink setup --provider openai │'
    expect(() => parseProviderList(duplicated)).toThrow()
  })
})
