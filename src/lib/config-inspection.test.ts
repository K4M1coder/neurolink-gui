import { expect, it } from 'vitest'
import { inspectConfigFile } from './config-inspection'

it('preserves unknown nested fields and distinguishes literal dotted keys', () => {
  const result = inspectConfigFile('config.json', '{"providers":{"openai":{"apiKey":"fixture"}},"unknown.key":[false,7]}')
  expect(result).toEqual({ status: 'ready', fields: [
    { path: 'providers.openai.apiKey', type: 'string', value: 'fixture' },
    { path: '"unknown.key".0', type: 'boolean', value: 'false' },
    { path: '"unknown.key".1', type: 'number', value: '7' },
  ] })
})

it('uses dotenv quoting, multiline and last-assignment semantics without resolving the environment', () => {
  const result = inspectConfigFile('C:\\synthetic\\.env', [
    '# comment', 'export OPENAI_MODEL=first', 'OPENAI_MODEL=second # comment',
    'OTHER="hash#value"', 'MULTILINE="first\\nsecond"', 'REFERENCE=${UNRESOLVED}',
  ].join('\r\n'))
  expect(result).toEqual({ status: 'ready', fields: [
    { path: 'OPENAI_MODEL', type: 'string', value: 'second' },
    { path: 'OTHER', type: 'string', value: 'hash#value' },
    { path: 'MULTILINE', type: 'string', value: 'first\nsecond' },
    { path: 'REFERENCE', type: 'string', value: '${UNRESOLVED}' },
  ] })
})

it('represents YAML aliases without expanding cycles or losing their source', () => {
  const result = inspectConfigFile('proxy-config.yaml', 'shared: &settings\n  model: fixture\n  self: *settings\ncopy: *settings\n')
  expect(result).toEqual({ status: 'ready', fields: [
    { path: 'shared.model', type: 'string', value: 'fixture' },
    { path: 'shared.self', type: 'reference', value: 'shared' },
    { path: 'copy', type: 'reference', value: 'shared' },
  ] })
})

it.each(['config.json', 'proxy-config.yaml', 'unknown.txt'])('reports %s failures without source fragments', (path) => {
  const result = inspectConfigFile(path, '{ "credential": [fixture-private')
  expect(result.status).toBe('failed')
  expect(JSON.stringify(result)).not.toContain('fixture-private')
})

it('projects exact MCP declarations without defaults, interpolation or SDK-validity claims', () => {
  const result = inspectConfigFile('C:\\synthetic\\.mcp-config.json', JSON.stringify({
    mcpServers: {
      'literal.<script>': {
        command: 'synthetic-private-command',
        args: ['${UNRESOLVED}', '--literal'],
        env: { ['API_KEY']: 'synthetic-private-key' },
        headers: { Authorization: 'synthetic-private-header' },
        extra: { unknown: false },
      },
      malformed: null,
      empty: {},
    },
  }))
  expect(result).toEqual(expect.objectContaining({ mcp: {
    status: 'ready', servers: [
      { name: 'literal.<script>', isObject: true, fields: [
        { path: 'command', type: 'string', value: 'synthetic-private-command' },
        { path: 'args.0', type: 'string', value: '${UNRESOLVED}' },
        { path: 'args.1', type: 'string', value: '--literal' },
        { path: 'env.API_KEY', type: 'string', value: 'synthetic-private-key' },
        { path: 'headers.Authorization', type: 'string', value: 'synthetic-private-header' },
        { path: 'extra.unknown', type: 'boolean', value: 'false' },
      ] },
      { name: 'malformed', isObject: false, fields: [{ path: '(root)', type: 'null', value: 'null' }] },
      { name: 'empty', isObject: true, fields: [] },
    ],
  } }))
})

it('distinguishes missing or malformed MCP maps from a declared empty map', () => {
  for (const content of ['{}', 'null', '[]', '{"mcpServers":[]}', '{"mcpServers":"synthetic-private"}']) {
    const result = inspectConfigFile('.mcp-config.json', content)
    expect(result).toEqual(expect.objectContaining({ mcp: {
      status: 'failed', message: 'MCP declarations require a JSON object with a mcpServers object.',
    } }))
  }
  expect(inspectConfigFile('custom.json', '{"mcpServers":{}}')).toEqual({
    status: 'ready', fields: [{ path: 'mcpServers', type: 'object', value: '{}' }],
    mcp: { status: 'ready', servers: [] },
  })
  expect(inspectConfigFile('config.yaml', 'mcpServers: {}')).toEqual({
    status: 'ready', fields: [{ path: 'mcpServers', type: 'object', value: '{}' }],
  })
})
