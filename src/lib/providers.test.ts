import { describe, expect, it } from 'vitest'
import { parseProviderList } from './providers'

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
