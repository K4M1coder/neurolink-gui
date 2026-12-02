import { describe, expect, it } from 'vitest'
import { parseModelRegistry } from './models'

describe('installed NeuroLink model registry', () => {
  it('reads model rows and preserves their source identifiers', () => {
    expect(parseModelRegistry('[{"id":"gpt-4o","name":"GPT-4 Omni","provider":"openai","aliases":["gpt4o"]}]'))
      .toEqual([{ id: 'gpt-4o', name: 'GPT-4 Omni', provider: 'openai', aliases: ['gpt4o'] }])
    expect(parseModelRegistry('[]')).toEqual([])
  })

  it('rejects invalid or incomplete registry output', () => {
    expect(() => parseModelRegistry('not JSON')).toThrow()
    expect(() => parseModelRegistry('[{"id":"model"}]')).toThrow()
    expect(() => parseModelRegistry('{}')).toThrow()
  })
})
