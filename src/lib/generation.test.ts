import { expect, it } from 'vitest'
import { buildGenerationArgs, createGenerationOutput, parseGenerationResult } from './generation'

const model = { id: 'test-model', name: 'Test Model', provider: 'openai', aliases: [], category: 'general' }
const draft = { prompt: '--output=outside\nA & B | "quoted"', system: 'Keep "literal" instructions', model: model.id, provider: model.provider, temperature: 0.7, maxTokens: 1000 }

it('preserves literal generation inputs and refuses invalid or unlisted text targets before execution', () => {
  const args = buildGenerationArgs(draft, [model])
  expect(args).toContain(`--input=${draft.prompt}`)
  expect(args).toContain(`--system=${draft.system}`)
  expect(args).toEqual(expect.arrayContaining(['--format=json', '--quiet', '--disableTools', '--disableInternalFallback', '--outputMode=text']))
  expect(args.filter((value) => value.startsWith('--input='))).toHaveLength(1)
  for (const changed of [{ prompt: ' ' }, { temperature: NaN }, { temperature: 1.1 }, { maxTokens: 0 }, { maxTokens: 1.5 }, { provider: 'other' }, { prompt: 'é'.repeat(4097) }]) {
    expect(() => buildGenerationArgs({ ...draft, ...changed }, [model])).toThrow()
  }
  expect(() => buildGenerationArgs(draft, [{ ...model, category: 'image' }])).toThrow()
  expect(() => buildGenerationArgs(draft, [])).toThrow()
})

it('only publishes validated content and reported identities, never raw private failures or metadata', () => {
  expect(parseGenerationResult(JSON.stringify({ content: 'Readable\nresult', provider: 'openai', model: 'test-model', ['apiKey']: 'fixture-private-metadata' })))
    .toEqual({ content: 'Readable\nresult', provider: 'openai', model: 'test-model' })
  expect(parseGenerationResult('{"content":"No identity reported"}')).toEqual({ content: 'No identity reported', provider: null, model: null })
  for (const value of ['fixture-private-invalid-json', '{"content":""}', '{"content":12}', '{"content":"ok","provider":{}}']) {
    expect(() => parseGenerationResult(value)).toThrow('Unrecognized generation result from NeuroLink.')
  }
})

it('collects only stdout and reports overflow without accepting a partial response', () => {
  const output = createGenerationOutput()
  output.append('stderr', 'fixture-private-diagnostic')
  output.append('stdout', '{"content":"ok"}')
  expect(parseGenerationResult(output.finish()).content).toBe('ok')
  const tooLarge = createGenerationOutput()
  tooLarge.append('stdout', 'x'.repeat(8 * 1024 * 1024 + 1))
  tooLarge.append('stdout', '{"content":"not accepted"}')
  expect(() => tooLarge.finish()).toThrow('Generation output exceeded the 8 MiB GUI limit.')
})
