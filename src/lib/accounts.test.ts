import { describe, expect, it } from 'vitest'
import { parseAccounts } from './accounts'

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
})
