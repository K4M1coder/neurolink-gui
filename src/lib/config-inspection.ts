import { parse as parseDotenv } from 'dotenv'
import { load as parseYaml, YAMLException } from 'js-yaml'

export interface ConfigField {
  path: string
  type: string
  value: string
}

export interface McpServerDeclaration {
  name: string
  isObject: boolean
  fields: ConfigField[]
}

type McpDeclarations =
  | { status: 'ready'; servers: McpServerDeclaration[] }
  | { status: 'failed'; message: string }

export type ConfigInspection =
  | { status: 'ready'; fields: ConfigField[]; mcp?: McpDeclarations }
  | { status: 'failed'; message: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function fieldPath(parts: string[]): string {
  return parts.map((part) => /^[A-Za-z0-9_-]+$/.test(part) ? part : JSON.stringify(part)).join('.') || '(root)'
}

function projectFields(root: unknown): ConfigField[] {
  const fields: ConfigField[] = []
  const seen = new WeakMap<object, string>()
  const pending: Array<{ parts: string[]; value: unknown }> = [{ parts: [], value: root }]
  while (pending.length) {
    const frame = pending.pop()!
    const path = fieldPath(frame.parts)
    const value = frame.value
    if (value instanceof Date) {
      fields.push({ path, type: 'timestamp', value: value.toISOString() })
    } else if (value !== null && typeof value === 'object') {
      const reference = seen.get(value)
      if (reference !== undefined) {
        fields.push({ path, type: 'reference', value: reference })
        continue
      }
      seen.set(value, path)
      const children: Array<[string, unknown]> = Array.isArray(value)
        ? value.map((child: unknown, index): [string, unknown] => [String(index), child])
        : Object.entries(value)
      if (!children.length && frame.parts.length) {
        fields.push({ path, type: Array.isArray(value) ? 'array' : 'object', value: Array.isArray(value) ? '[]' : '{}' })
      }
      for (const [key, child] of children.reverse()) {
        pending.push({ parts: [...frame.parts, key], value: child })
      }
    } else {
      fields.push({ path, type: value === null ? 'null' : typeof value, value: String(value) })
    }
  }
  return fields
}

export function configFileFormat(path: string): 'dotenv' | 'json' | 'yaml' | null {
  const name = path.toLowerCase().split(/[\\/]/).at(-1) ?? ''
  if (name === '.env' || name.startsWith('.env.') || name.endsWith('.env')) return 'dotenv'
  if (name.endsWith('.json')) return 'json'
  if (name.endsWith('.yaml') || name.endsWith('.yml')) return 'yaml'
  return null
}

export function inspectConfigFile(path: string, content: string): ConfigInspection {
  const format = configFileFormat(path)
  let value: unknown
  try {
    if (format === 'dotenv') {
      value = parseDotenv(content)
    } else if (format === 'json') {
      value = JSON.parse(content)
    } else if (format === 'yaml') {
      value = parseYaml(content)
      if (value === undefined) return { status: 'ready', fields: [] }
    } else {
      return { status: 'failed', message: 'Unsupported file format. Choose dotenv, JSON or YAML, or explicitly open the raw editor.' }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError) && !(error instanceof YAMLException)) throw error
    return { status: 'failed', message: 'Cannot inspect this file: invalid syntax. Original text is preserved; use the confirmed raw editor to review it.' }
  }
  const result: ConfigInspection = { status: 'ready', fields: projectFields(value) }
  const name = path.toLowerCase().split(/[\\/]/).at(-1)
  if (format === 'json' && (name === '.mcp-config.json' || isRecord(value) && Object.hasOwn(value, 'mcpServers'))) {
    result.mcp = isRecord(value) && isRecord(value.mcpServers)
      ? { status: 'ready', servers: Object.entries(value.mcpServers).map(([name, declaration]) => ({
        name, isObject: isRecord(declaration), fields: projectFields(declaration),
      })) }
      : { status: 'failed', message: 'MCP declarations require a JSON object with a mcpServers object.' }
  }
  return result
}
