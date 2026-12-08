import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const output = resolve(process.argv[2] || join(root, 'dist/sbom'))
const files = [
  ['pnpm-lock.yaml', 'javascript.cdx.json', 'npm'],
  ['src-tauri/Cargo.lock', 'rust.cdx.json', 'cargo'],
]
const syft = process.env.SYFT_BINARY || 'syft'
const syftConfig = join(root, 'scripts/sbom/syft.yaml')
const syftEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('SYFT_')),
)

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  })
  if (result.error || result.status !== 0) {
    throw new Error(`${command}: ${result.error?.message || result.stderr || `exit ${result.status}`}`)
  }
  return result.stdout
}

function clearOutputs() {
  for (const [, file] of files) rmSync(join(output, file), { force: true })
}

try {
  clearOutputs()
  const version = JSON.parse(run(syft, ['version', '--output', 'json', '--config', syftConfig], syftEnv))
  if (version.version !== '1.34.1') {
    throw new Error(`Syft 1.34.1 is required; found ${version.version || 'unknown'}`)
  }
  // Resolve with --locked so Cargo cannot change the inputs after the SBOM.
  run('cargo', ['metadata', '--locked', '--format-version', '1', '--manifest-path', 'src-tauri/Cargo.toml'])
  const boms = files.map(([lock, , ecosystem]) => {
    const json = run(syft, [
      'scan', `file:${lock}`, '--output', 'cyclonedx-json',
      '--config', syftConfig,
    ], syftEnv)
    const bom = JSON.parse(json)
    if (bom.bomFormat !== 'CycloneDX' || !Array.isArray(bom.components) ||
        !bom.components.some(component => component.purl?.startsWith(`pkg:${ecosystem}/`))) {
      throw new Error(`${lock}: empty or invalid CycloneDX ${ecosystem} inventory`)
    }
    return json
  })
  mkdirSync(output, { recursive: true })
  files.forEach(([, file], index) => writeFileSync(join(output, file), boms[index]))
  console.log(`SBOM: wrote JavaScript and Rust CycloneDX inventories to ${output}`)
} catch (error) {
  clearOutputs()
  console.error(`SBOM generation failed: ${error.message}`)
  process.exitCode = 1
}
