'use strict'
// Paths are resolved inside the selected runtime, including WSL.
const fs = require('node:fs')
const path = require('node:path')
const { TextDecoder } = require('node:util')

try {
  const [selectedNode, selectedPackage, platform] = process.argv.slice(1)
  if (process.platform !== platform || !path.isAbsolute(selectedNode) ||
      !path.isAbsolute(selectedPackage)) throw new Error('Invalid runtime or path')
  const node = fs.realpathSync(selectedNode)
  const actualNode = fs.realpathSync(process.execPath)
  if (node !== actualNode || !fs.statSync(node).isFile() ||
      path.basename(node).toLowerCase() !== (platform === 'win32' ? 'node.exe' : 'node')) {
    throw new Error('Selected Node mismatch')
  }
  const packageRoot = fs.realpathSync(selectedPackage)
  if (!fs.statSync(packageRoot).isDirectory()) throw new Error('Invalid package root')
  const manifestPath = fs.realpathSync(path.join(packageRoot, 'package.json'))
  if (path.dirname(manifestPath) !== packageRoot || !fs.statSync(manifestPath).isFile()) {
    throw new Error('Manifest outside package')
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(manifestPath))
  const manifest = JSON.parse(text)
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.neurolink
  if (manifest.name !== '@juspay/neurolink' ||
      typeof manifest.version !== 'string' || !manifest.version.trim() ||
      typeof bin !== 'string' || !bin || path.isAbsolute(bin)) {
    throw new Error('Invalid NeuroLink manifest')
  }
  const requestedEntry = path.resolve(packageRoot, bin)
  const requestedRelative = path.relative(packageRoot, requestedEntry)
  if (!requestedRelative || requestedRelative === '..' ||
      requestedRelative.startsWith('..' + path.sep) || path.isAbsolute(requestedRelative)) {
    throw new Error('Entry outside package')
  }
  const entry = fs.realpathSync(requestedEntry)
  const relative = path.relative(packageRoot, entry)
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) ||
      path.isAbsolute(relative) || !fs.statSync(entry).isFile()) {
    throw new Error('Entry outside package')
  }
  process.stdout.write(JSON.stringify({
    status: 'found', node, package: packageRoot, entry,
    name: manifest.name, version: manifest.version,
  }))
} catch (error) {
  process.stdout.write(JSON.stringify({
    status: error?.code === 'ENOENT' ? 'missing' : 'error',
    message: 'Installation inspection failed',
  }))
}
