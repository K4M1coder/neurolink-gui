export interface ModelStatistics {
  total: number
  providers: number
  deprecated: number
  byProvider: Record<string, number>
  byCategory: Record<string, number>
  capabilities: Record<string, number>
  pricing: { average: number | null; min: number | null; max: number | null; free: number }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isCounts(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every(isCount)
}

function isPrice(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0)
}

export function parseModelStatistics(text: string): ModelStatistics {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error('Unrecognized model statistics from NeuroLink')
  }
  if (!isRecord(value) || !isCount(value.total) || !isCount(value.providers) ||
      !isCount(value.deprecated) || !isCounts(value.byProvider) ||
      !isCounts(value.byCategory) || !isCounts(value.capabilities) ||
      !isRecord(value.pricing) || !isCount(value.pricing.free) ||
      !isPrice(value.pricing.average) || !isPrice(value.pricing.min) ||
      !isPrice(value.pricing.max)) {
    throw new Error('Unrecognized model statistics from NeuroLink')
  }
  return {
    total: value.total, providers: value.providers, deprecated: value.deprecated,
    byProvider: value.byProvider, byCategory: value.byCategory, capabilities: value.capabilities,
    pricing: {
      average: value.pricing.average, min: value.pricing.min,
      max: value.pricing.max, free: value.pricing.free,
    },
  }
}
