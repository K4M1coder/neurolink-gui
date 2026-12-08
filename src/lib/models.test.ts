import { describe, expect, it } from 'vitest'
import { parseModelComparison, parseModelRegistry, parseResolvedModel, parseModelSearch, parseModelRecommendation } from './models'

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

  const details = {
    id: 'fixture', name: 'Fixture', provider: 'fixture', aliases: ['fastest'],
    description: 'Synthetic description', category: 'general', capabilities: ['streaming'],
    pricing: { input: '$0.001/1K tokens', output: '$0.002/1K tokens' },
    performance: { speed: 'fast', quality: 'high', accuracy: 'high' },
    contextSize: '128K tokens', maxOutput: '4K tokens', releaseDate: '2025-01-01',
  }

  const comparison = {
    models: [details],
    summary: {
      capabilities: [{ capability: 'streaming', supportedBy: ['fixture'], count: 1 }],
      performance: [{ type: 'fast', models: ['fixture'] }],
      pricing: { cheapest: 'fixture', mostExpensive: 'fixture' },
      contextSize: { largest: 'fixture', smallest: 'fixture' },
    },
  }

  it('reads ranked search metadata, scores/reasons and the exact SDK no-results response', () => {
    const ranked = { ...details, relevanceScore: 15, matchReasons: ['Has capability: streaming'] }
    expect(parseModelSearch(JSON.stringify([ranked]))).toEqual([ranked])
    expect(parseModelSearch('[]')).toEqual([])
    expect(parseModelSearch('\u001b[33mNo models found matching your criteria.\u001b[39m\n')).toEqual([])
  })

  it('preserves recommendation scores above 100, rationale and full alternatives', () => {
    const recommended = { recommended: details, score: 174, reasoning: ['SDK explanation'], alternatives: [details] }
    expect(parseModelRecommendation(JSON.stringify(recommended))).toEqual(recommended)
    expect(parseModelRecommendation(JSON.stringify({ ...recommended, score: 0, alternatives: [] })).score).toBe(0)
  })

  it('refuses malformed ranking shapes and arbitrary/private output rather than reporting empty success', () => {
    const search = { ...details, relevanceScore: 15, matchReasons: ['SDK explanation'] }
    for (const changed of [{ relevanceScore: null }, { relevanceScore: -1 }, { matchReasons: [1] }, { pricing: [] }]) {
      expect(() => parseModelSearch(JSON.stringify([{ ...search, ...changed }]))).toThrow('Unrecognized model search')
    }
    const best = { recommended: details, score: 174, reasoning: [], alternatives: [] }
    for (const changed of [{ score: null }, { score: -1 }, { reasoning: [1] }, { alternatives: [{}] }]) {
      expect(() => parseModelRecommendation(JSON.stringify({ ...best, ...changed }))).toThrow('Unrecognized model recommendation')
    }
    for (const parse of [parseModelSearch, parseModelRecommendation]) {
      expect(() => parse('fixture-private')).toThrow(/^Unrecognized model/)
      expect(() => parse('No models found matching your criteria.\nfixture-private')).toThrow(/^Unrecognized model/)
    }
  })

  it('preserves comparison model metadata and SDK summary memberships', () => {
    expect(parseModelComparison(JSON.stringify(comparison), 1)).toEqual(comparison)
    expect(parseModelComparison(JSON.stringify({ ...comparison, models: [details, details] }), 2).models).toHaveLength(2)
  })

  it('rejects partial comparison selections and inconsistent summary identifiers or counts', () => {
    expect(() => parseModelComparison(JSON.stringify(comparison), 2)).toThrow('did not return every selected model')
    for (const changed of [
      { pricing: { cheapest: 'unknown', mostExpensive: 'fixture' } },
      { capabilities: [{ capability: 'streaming', supportedBy: ['fixture'], count: 2 }] },
      { capabilities: [{ capability: 'streaming', supportedBy: ['fixture', 'fixture'], count: 2 }] },
      { performance: [{ type: 'fast', models: ['unknown'] }] },
    ]) {
      expect(() => parseModelComparison(JSON.stringify({ ...comparison, summary: { ...comparison.summary, ...changed } }), 1))
        .toThrow('Unrecognized model comparison')
    }
    expect(() => parseModelComparison('fixture-private', 1)).toThrow('Unrecognized model comparison')
  })

  it('preserves SDK model details and exact formatted rates and limits', () => {
    expect(parseResolvedModel(JSON.stringify(details))).toEqual(details)
    expect(parseResolvedModel(JSON.stringify({ ...details, releaseDate: undefined,
      performance: { speed: 'fast', quality: 'high' } })).performance.accuracy).toBeUndefined()
  })

  it('rejects incomplete detail shapes rather than presenting missing limits or prices', () => {
    for (const changed of [{ pricing: [] }, { capabilities: [1] }, { contextSize: 128 },
      { performance: { speed: 'fast' } }, { releaseDate: null }]) {
      expect(() => parseResolvedModel(JSON.stringify({ ...details, ...changed })))
        .toThrow('Unrecognized model details from NeuroLink')
    }
    expect(() => parseResolvedModel('[]')).toThrow('Unrecognized model details from NeuroLink')
  })

  it('does not disclose malformed source fragments in either model parser', () => {
    for (const parse of [parseModelRegistry, parseResolvedModel]) {
      let error: unknown
      try { parse('fixture-private') } catch (caught) { error = caught }
      expect(String(error)).not.toContain('fixture-private')
      expect(String(error)).toContain('Unrecognized model')
    }
  })
})
