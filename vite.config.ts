import react from '@vitejs/plugin-react'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

function sbomPlugin(): Plugin {
  let projectRoot = ''
  let sbomOutput = ''
  return {
    name: 'neurolink-sbom',
    apply: 'build',
    configResolved(config) {
      projectRoot = dirname(config.configFile ?? resolve(config.root, 'vite.config.ts'))
      sbomOutput = resolve(config.root, config.build.outDir, 'sbom')
    },
    writeBundle() {
      const result = spawnSync(process.execPath, [
        join(projectRoot, 'scripts', 'sbom', 'generate.mjs'),
        sbomOutput,
      ], { cwd: projectRoot, stdio: 'inherit' })
      if (result.error || result.status !== 0) {
        this.error(`SBOM generation failed: ${result.error?.message ?? `exit ${result.status}`}`)
      }
    },
  }
}

export default defineConfig({ plugins: [react(), sbomPlugin()] })
