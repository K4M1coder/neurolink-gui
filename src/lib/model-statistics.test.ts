import { expect, it } from 'vitest'
import { parseModelStatistics } from './model-statistics'

const statistics = {
  total: 2, providers: 1, deprecated: 0,
  byProvider: { fixture: 2 }, byCategory: { chat: 2 },
  capabilities: { streaming: 1 },
  pricing: { average: 0.001, min: 0, max: 0.002, free: 1 },
}

it('preserves SDK totals, breakdowns and pricing without deriving usage or availability', () => {
  expect(parseModelStatistics(JSON.stringify(statistics))).toEqual(statistics)
  expect(parseModelStatistics(JSON.stringify({
    ...statistics, total: 0, providers: 0,
    byProvider: {}, byCategory: {}, capabilities: {},
    pricing: { average: null, min: null, max: null, free: 0 },
  })).pricing.average).toBeNull()
})

it.each([
  'fixture-private',
  JSON.stringify({ ...statistics, total: -1 }),
  JSON.stringify({ ...statistics, byProvider: { fixture: 'fixture-private' } }),
  JSON.stringify({ ...statistics, pricing: { average: 1 } }),
])('rejects invalid statistics without returning source fragments', (text) => {
  expect(() => parseModelStatistics(text)).toThrow('Unrecognized model statistics from NeuroLink')
  try { parseModelStatistics(text) } catch (error) {
    expect(String(error)).not.toContain('fixture-private')
  }
})
