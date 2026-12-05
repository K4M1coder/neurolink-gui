export interface OpenAIConfig {
  apiKey: string
  model: string
}

export function validateOpenAIConfig(apiKey: string, model: string): string | null {
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(apiKey)) {
    return 'API key must start with sk- and contain at least 20 letters, numbers, underscores or hyphens after it.'
  }
  if (model && !/^[A-Za-z0-9._-]+$/.test(model)) {
    return 'Model may contain only letters, numbers, periods, underscores and hyphens.'
  }
  return null
}

export function parseOpenAIEnv(text: string): OpenAIConfig {
  const values = new Map<string, string>()
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^(OPENAI_API_KEY|OPENAI_MODEL)\s*=\s*(.*)$/.exec(line)
    if (!match || values.has(match[1])) {
      throw new Error('Import supports only one OPENAI_API_KEY and one OPENAI_MODEL entry.')
    }
    let value = match[2].trim()
    if (value.startsWith('"') || value.startsWith("'")) {
      if (value.length < 2 || value.at(-1) !== value[0]) throw new Error('Invalid quoted value in import.')
      value = value.slice(1, -1)
    }
    values.set(match[1], value)
  }
  const config = { apiKey: values.get('OPENAI_API_KEY') ?? '', model: values.get('OPENAI_MODEL') ?? '' }
  const error = validateOpenAIConfig(config.apiKey, config.model)
  if (error) throw new Error(error)
  return config
}
