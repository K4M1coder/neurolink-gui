import { stripCliColors } from './cli'
import type { DiscoveredModel } from './models'

export interface GenerationDraft {
  prompt: string
  system: string
  provider: string
  model: string
  temperature: number
  maxTokens: number
}

export interface GenerationResult {
  content: string
  provider: string | null
  model: string | null
}

export type GenerationOutcome =
  | { status: 'finished'; result: GenerationResult }
  | { status: 'cancelled' }
  | { status: 'failed'; reason: 'process' | 'invalid-output' | 'output-limit' }

export class GenerationOutputError extends Error {
  readonly reason: 'invalid-output' | 'output-limit'
  constructor(reason: 'invalid-output' | 'output-limit', message: string) {
    super(message)
    this.reason = reason
  }
}

export function textGenerationModels(models: readonly DiscoveredModel[]): DiscoveredModel[] {
  return models.filter((model) => model.category === 'general' || model.category === 'reasoning')
}

export function buildGenerationArgs(draft: GenerationDraft, models: readonly DiscoveredModel[]): string[] {
  if (!draft.prompt.trim() || draft.prompt.includes('\0') || draft.system.includes('\0') ||
      new TextEncoder().encode(draft.prompt + draft.system).length > 8192 ||
      !Number.isFinite(draft.temperature) || draft.temperature < 0 || draft.temperature > 1 ||
      !Number.isSafeInteger(draft.maxTokens) || draft.maxTokens <= 0 ||
      !/^[a-z][a-z0-9-]*$/.test(draft.provider) ||
      !textGenerationModels(models).some((model) => model.id === draft.model && model.provider === draft.provider)) {
    throw new Error('Enter a prompt, a loaded text model and valid generation settings within the 8 KiB input limit.')
  }
  return [
    '--quiet', '--noColor', '--disableTools', '--disableInternalFallback', '--format=json', '--outputMode=text',
    `--provider=${draft.provider}`, `--model=${draft.model}`, `--temperature=${draft.temperature}`,
    `--maxTokens=${draft.maxTokens}`, `--input=${draft.prompt}`,
    ...(draft.system ? [`--system=${draft.system}`] : []),
  ]
}

export function parseGenerationResult(text: string): GenerationResult {
  const message = 'Unrecognized generation result from NeuroLink.'
  let value: unknown
  try {
    value = JSON.parse(stripCliColors(text))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new GenerationOutputError('invalid-output', message)
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new GenerationOutputError('invalid-output', message)
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(value))
  if (typeof fields.content !== 'string' || !fields.content.trim() ||
      [fields.provider, fields.model].some((field) => field !== undefined && (typeof field !== 'string' || !field.trim()))) {
    throw new GenerationOutputError('invalid-output', message)
  }
  return {
    content: fields.content,
    provider: typeof fields.provider === 'string' ? fields.provider : null,
    model: typeof fields.model === 'string' ? fields.model : null,
  }
}

export function createGenerationOutput() {
  const parts: string[] = []
  let size = 0
  let overflow = false
  return {
    append(stream: 'stdout' | 'stderr', text: string) {
      if (stream !== 'stdout' || overflow) return
      size += new TextEncoder().encode(text).length + 1
      if (size > 8 * 1024 * 1024) {
        overflow = true
        parts.length = 0
      } else {
        parts.push(text)
      }
    },
    finish() {
      if (overflow) throw new GenerationOutputError('output-limit', 'Generation output exceeded the 8 MiB GUI limit.')
      const text = parts.join('\n')
      parts.length = 0
      return text
    },
  }
}
