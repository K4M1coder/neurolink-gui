import { describe, expect, it } from 'vitest'
import { parseOpenAIEnv, validateOpenAIConfig } from './openai-config'

const key = 'sk-' + 'abcdefghijklmnopqrst'

describe('OpenAI configuration input', () => {
  it('imports only supported dotenv fields, including quoted values', () => {
    expect(parseOpenAIEnv(`# synthetic\nOPENAI_API_KEY="${key}"\nOPENAI_MODEL=gpt-4o\n`))
      .toEqual({ apiKey: key, model: 'gpt-4o' })
  })

  it.each([
    `OPENAI_API_KEY=${key}\nOTHER=value`,
    `OPENAI_API_KEY=${key}\nOPENAI_API_KEY=${key}`,
    'OPENAI_API_KEY="unclosed',
    'OPENAI_MODEL=gpt-4o',
  ])('refuses ambiguous or incomplete imports', (input) => {
    expect(() => parseOpenAIEnv(input)).toThrow()
  })

  it('rejects invalid key and model rather than serializing additional lines', () => {
    expect(validateOpenAIConfig('invalid', '')).toContain('API key')
    expect(validateOpenAIConfig(`${key}\n`, '')).toContain('API key')
    expect(validateOpenAIConfig(key, 'gpt-4o\n')).toContain('Model')
    expect(validateOpenAIConfig(key, 'gpt-4o\nOTHER=value')).toContain('Model')
    expect(validateOpenAIConfig(key, 'gpt-4o')).toBeNull()
  })
})
