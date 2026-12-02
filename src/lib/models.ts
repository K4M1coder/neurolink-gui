export interface DiscoveredModel {
  id: string
  name: string
  provider: string
  aliases: string[]
}

export function parseModelRegistry(text: string): DiscoveredModel[] {
  const parsed: unknown = JSON.parse(text)
  if (!Array.isArray(parsed)) throw new Error('Unrecognized model registry from NeuroLink')
  return parsed.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Unrecognized model registry entry')
    const model = value as Record<string, unknown>
    if (typeof model.id !== 'string' || typeof model.name !== 'string' ||
        typeof model.provider !== 'string' || !Array.isArray(model.aliases) ||
        !model.aliases.every((alias: unknown) => typeof alias === 'string')) {
      throw new Error('Unrecognized model registry entry')
    }
    return { id: model.id, name: model.name, provider: model.provider, aliases: model.aliases }
  })
}
