import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Extract the production script from the current checkout or snapshot.
const source = readFileSync(resolve('src-tauri', 'src', 'lib.rs'), 'utf8')
const match = source.match(/fn wsl_config_candidates[\s\S]*?let script = r#"([\s\S]*?)"#;/)
assert(match, 'Production WSL discovery script not found')
const directory = mkdtempSync(join(tmpdir(), 'neurolink-mcp-discovery-'))
console.log(`Owned fixture: ${directory}`)
const directoryStat = lstatSync(directory)
const mcp = join(directory, '.mcp-config.json')
const envFile = join(directory, '.env')
const contents = new Map([
  [mcp, '{"mcpServers":{"synthetic":{"command":"never-execute"}}}'],
  [envFile, 'FIXTURE=synthetic'],
])

function runDiscovery() {
  const result = spawnSync('/usr/bin/python3', ['-c', match[1]], {
    cwd: directory, env: { HOME: directory, PATH: '/usr/bin:/bin' },
    encoding: 'utf8', timeout: 10000,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  return result.stdout.trim() ? result.stdout.trim().split('\n') : []
}

try {
  assert.deepEqual(runDiscovery(), [])
  for (const [file, content] of contents) writeFileSync(file, content, { flag: 'wx' })
  const before = new Map([...contents].map(([file]) => {
    const stat = lstatSync(file)
    assert(stat.isFile() && !stat.isSymbolicLink())
    return [file, { dev: stat.dev, ino: stat.ino, mode: stat.mode, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs }]
  }))
  assert.deepEqual(runDiscovery(), [envFile, mcp].sort())
  assert.deepEqual(readdirSync(directory).sort(), ['.env', '.mcp-config.json'])
  const currentDirectory = lstatSync(directory)
  assert(currentDirectory.isDirectory() && !currentDirectory.isSymbolicLink())
  assert.equal(currentDirectory.dev, directoryStat.dev)
  assert.equal(currentDirectory.ino, directoryStat.ino)
  for (const [file, content] of contents) {
    const stat = lstatSync(file)
    assert(stat.isFile() && !stat.isSymbolicLink())
    assert.deepEqual(
      { dev: stat.dev, ino: stat.ino, mode: stat.mode, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs },
      before.get(file),
    )
    assert.equal(readFileSync(file, 'utf8'), content)
  }
  // Only remove the two verified files and the now-empty owned directory.
  for (const file of contents.keys()) unlinkSync(file)
  rmdirSync(directory)
  console.log('Production WSL discovery: missing, MCP and dotenv verified; fixture unchanged.')
} catch (error) {
  console.error(`Discovery check failed; preserve fixture: ${directory}`)
  throw error
}
