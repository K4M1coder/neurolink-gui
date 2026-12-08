import { stripCliColors } from './cli.ts'

export interface DiscoveredModel {
  id: string
  name: string
  provider: string
  aliases: string[]
  category?: string
}

export interface ResolvedModel extends DiscoveredModel {
  description: string
  category: string
  capabilities: string[]
  pricing: { input: string; output: string }
  performance: { speed: string; quality: string; accuracy?: string }
  contextSize: string
  maxOutput: string
  releaseDate?: string
}

export interface ModelComparison {
  models: ResolvedModel[]
  summary: {
    capabilities: Array<{ capability: string; supportedBy: string[]; count: number }>
    performance: Array<{ type: string; models: string[] }>
    pricing: { cheapest: string; mostExpensive: string }
    contextSize: { largest: string; smallest: string }
  }
}

export interface RankedModel extends ResolvedModel {
  relevanceScore: number
  matchReasons: string[]
}

export interface ModelRecommendation {
  recommended: ResolvedModel
  score: number
  reasoning: string[]
  alternatives: ResolvedModel[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry: unknown) => typeof entry === 'string')
}

function parseJson(text: string, message: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error(message)
  }
}

function modelIdentity(value: unknown, message: string): DiscoveredModel {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' ||
      typeof value.provider !== 'string' || !isStrings(value.aliases) ||
      (value.category !== undefined && typeof value.category !== 'string')) throw new Error(message)
  return { id: value.id, name: value.name, provider: value.provider, aliases: value.aliases,
    ...(typeof value.category === 'string' ? { category: value.category } : {}) }
}

export function parseModelRegistry(text: string): DiscoveredModel[] {
  const message = 'Unrecognized model registry from NeuroLink'
  const parsed = parseJson(text, message)
  if (!Array.isArray(parsed)) throw new Error(message)
  return parsed.map((value: unknown) => modelIdentity(value, 'Unrecognized model registry entry'))
}

export function parseResolvedModel(text: string): ResolvedModel {
  const message = 'Unrecognized model details from NeuroLink'
  return resolvedModel(parseJson(text, message), message)
}

export function parseModelSearch(text: string): RankedModel[] {
  const message = 'Unrecognized model search from NeuroLink'
  if (stripCliColors(text).trim() === 'No models found matching your criteria.') return []
  const value = parseJson(text, message)
  if (!Array.isArray(value)) throw new Error(message)
  return value.map((row: unknown) => {
    const model = resolvedModel(row, message)
    if (!isRecord(row) || typeof row.relevanceScore !== 'number' || !Number.isFinite(row.relevanceScore) ||
        row.relevanceScore <= 0 || !isStrings(row.matchReasons)) throw new Error(message)
    return { ...model, relevanceScore: row.relevanceScore, matchReasons: row.matchReasons }
  })
}

export function parseModelRecommendation(text: string): ModelRecommendation {
  const message = 'Unrecognized model recommendation from NeuroLink'
  const value = parseJson(text, message)
  if (!isRecord(value) || typeof value.score !== 'number' || !Number.isFinite(value.score) ||
      value.score < 0 || !isStrings(value.reasoning) || !Array.isArray(value.alternatives)) throw new Error(message)
  return { recommended: resolvedModel(value.recommended, message), score: value.score,
    reasoning: value.reasoning, alternatives: value.alternatives.map((model: unknown) => resolvedModel(model, message)) }
}

function resolvedModel(value: unknown, message: string): ResolvedModel {
  const identity = modelIdentity(value, message)
  if (!isRecord(value) || typeof value.description !== 'string' ||
      typeof value.category !== 'string' || !isStrings(value.capabilities) ||
      !isRecord(value.pricing) || typeof value.pricing.input !== 'string' ||
      typeof value.pricing.output !== 'string' || !isRecord(value.performance) ||
      typeof value.performance.speed !== 'string' || typeof value.performance.quality !== 'string' ||
      (value.performance.accuracy !== undefined && typeof value.performance.accuracy !== 'string') ||
      typeof value.contextSize !== 'string' || typeof value.maxOutput !== 'string' ||
      (value.releaseDate !== undefined && typeof value.releaseDate !== 'string')) throw new Error(message)
  return {
    ...identity, description: value.description, category: value.category,
    capabilities: value.capabilities,
    pricing: { input: value.pricing.input, output: value.pricing.output },
    performance: { speed: value.performance.speed, quality: value.performance.quality, accuracy: value.performance.accuracy },
    contextSize: value.contextSize, maxOutput: value.maxOutput, releaseDate: value.releaseDate,
  }
}

export function parseModelComparison(text: string, selectedCount: number): ModelComparison {
  const message = 'Unrecognized model comparison from NeuroLink'
  const value = parseJson(text, message)
  if (!isRecord(value) || !Array.isArray(value.models) || !isRecord(value.summary)) throw new Error(message)
  if (value.models.length !== selectedCount || selectedCount < 1) {
    throw new Error('NeuroLink did not return every selected model. Check the references and retry.')
  }
  const models = value.models.map((model: unknown) => resolvedModel(model, message))
  const knownId = (id: unknown): id is string => typeof id === 'string' && models.some((model) => model.id === id)
  const members = (ids: unknown): ids is string[] => {
    if (!isStrings(ids)) return false
    const counts = new Map<string, number>()
    for (const id of ids) {
      const count = (counts.get(id) ?? 0) + 1
      if (count > models.filter((model) => model.id === id).length) return false
      counts.set(id, count)
    }
    return true
  }
  const summary = value.summary
  if (!isRecord(summary.pricing) || !knownId(summary.pricing.cheapest) || !knownId(summary.pricing.mostExpensive) ||
      !isRecord(summary.contextSize) || !knownId(summary.contextSize.largest) || !knownId(summary.contextSize.smallest) ||
      !Array.isArray(summary.capabilities) || !Array.isArray(summary.performance)) throw new Error(message)
  const capabilities = summary.capabilities.map((row: unknown) => {
    if (!isRecord(row) || typeof row.capability !== 'string' || !members(row.supportedBy) ||
        !Number.isInteger(row.count) || row.count !== row.supportedBy.length) throw new Error(message)
    return { capability: row.capability, supportedBy: row.supportedBy, count: row.supportedBy.length }
  })
  const performance = summary.performance.map((row: unknown) => {
    if (!isRecord(row) || typeof row.type !== 'string' || !members(row.models)) throw new Error(message)
    return { type: row.type, models: row.models }
  })
  return { models, summary: {
    capabilities, performance,
    pricing: { cheapest: summary.pricing.cheapest, mostExpensive: summary.pricing.mostExpensive },
    contextSize: { largest: summary.contextSize.largest, smallest: summary.contextSize.smallest },
  } }
}
