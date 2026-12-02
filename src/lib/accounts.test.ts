import { describe, expect, it } from 'vitest'
import { accountPoolArguments, accountRemovalArguments, codexImportArguments, parseAccounts } from './accounts'

describe('NeuroLink account list', () => {
  it('reads account identities and status without retaining credentials', () => {
    const accounts = parseAccounts('[{"key":"anthropic:work","provider":"anthropic","label":"work","tokenStatus":"valid","token":"synthetic"}]')
    expect(accounts).toEqual([{ key: 'anthropic:work', provider: 'anthropic', label: 'work', status: 'valid' }])
    expect(JSON.stringify(accounts)).not.toContain('synthetic')
    expect(parseAccounts('[]')).toEqual([])
  })

  it('rejects unknown response shapes', () => {
    expect(() => parseAccounts('{}')).toThrow()
    expect(() => parseAccounts('[{"provider":"openai"}]')).toThrow()
  })

  it('targets only the selected account when removing it', () => {
    expect(accountRemovalArguments({ key: 'anthropic:work', provider: 'anthropic', label: 'work', status: 'valid' }))
      .toEqual(['auth', 'remove', 'anthropic', '--account=anthropic:work'])
    expect(accountRemovalArguments({ key: 'anthropic', provider: 'anthropic', label: '', status: 'valid' }))
      .toEqual(['auth', 'remove', 'anthropic'])
  })

  it('refuses mismatched and option-shaped provider identities', () => {
    expect(() => accountRemovalArguments({ key: 'codex:work', provider: 'anthropic', label: 'work', status: 'valid' })).toThrow()
    expect(() => accountRemovalArguments({ key: '--help', provider: '--help', label: '', status: 'unknown' })).toThrow()
    expect(() => accountRemovalArguments({ key: 'anthropic:work&command', provider: 'anthropic', label: 'work&command', status: 'valid' })).toThrow()
  })

  it('builds safe account pool actions for the selected identity', () => {
    const account = { key: 'anthropic:work', provider: 'anthropic', label: 'work', status: 'valid' }
    expect(accountPoolArguments(account, 'disable')).toEqual(['auth', 'disable', 'anthropic:work'])
    expect(accountPoolArguments(account, 'enable')).toEqual(['auth', 'enable', 'anthropic:work'])
    expect(() => accountPoolArguments({ ...account, key: 'anthropic:work&command' }, 'disable')).toThrow()
    expect(() => accountPoolArguments({ ...account, key: 'codex:work' }, 'enable')).toThrow()
  })

  it('builds a bounded Codex credential import without forced overwrites', () => {
    expect(codexImportArguments('team-work')).toEqual(['auth', 'login', 'codex', '--label=team-work'])
    expect(() => codexImportArguments('')).toThrow()
    expect(() => codexImportArguments('a&b')).toThrow()
  })
})
