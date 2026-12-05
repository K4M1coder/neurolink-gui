// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import App from '../App'
import { INVENTORY_STORAGE_KEY } from './domain'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))

let root: Root
let container: HTMLDivElement
let storage: Map<string, string>
let getItem: ReturnType<typeof vi.fn<(key: string) => string | null>>
let setItem: ReturnType<typeof vi.fn<(key: string, value: string) => void>>
let removeItem: ReturnType<typeof vi.fn<(key: string) => void>>
const historical = '{"accounts":[{"id":"old","name":"synthetic-private-note"}],"keys":[{"id":"key"}],"providers":[{"id":"provider"}],"connections":[{"id":"connection"}],"models":[{"id":"model"}],"extra":"keep exactly"}'

function button(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find((item) => item.textContent === label)
  if (!found) throw new Error(`Missing button: ${label}`)
  return found
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  storage = new Map([[INVENTORY_STORAGE_KEY, historical]])
  getItem = vi.fn((key: string) => storage.get(key) ?? null)
  setItem = vi.fn((key: string, value: string) => { storage.set(key, value) })
  removeItem = vi.fn((key: string) => { storage.delete(key) })
  vi.stubGlobal('localStorage', { getItem, setItem, removeItem })
  vi.mocked(invoke).mockReset()
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'inspect_environment') return { runtime: 'windows', node: 'synthetic', npm: 'synthetic', neurolink: 'synthetic', wsl_distributions: [] }
    if (command === 'discover_cli') return 'Commands:\n  auth  Authentication\n  generate  Generate'
    if (command === 'discover_accounts') return JSON.stringify([{ key: 'codex:synthetic', provider: 'codex', label: 'synthetic', tokenStatus: 'valid' }])
    if (command === 'discover_providers') return 'NeuroLink Supported AI Providers\n│ Synthetic Provider │\n│ Setup: neurolink setup --provider synthetic │'
    if (command === 'discover_models') return '[{"id":"synthetic-model","name":"Synthetic Model","provider":"synthetic","aliases":[]}]'
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => { root.render(<App />) })
})

afterEach(async () => {
  await act(async () => { root.unmount() })
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
})

it('shows discovered resources without exposing or changing historical notes', async () => {
  expect(button('Install')).toBeTruthy()
  expect([...container.querySelectorAll('nav button')].map((item) => item.textContent)).not.toContain('Keys')
  expect([...container.querySelectorAll('nav button')].map((item) => item.textContent)).not.toContain('Connections')
  for (const [view, action, resource] of [
    ['Users & accounts', 'Sync accounts', 'codex:synthetic'],
    ['Providers', 'Discover providers', 'Synthetic Provider'],
    ['Models', 'Load model registry', 'Synthetic Model'],
  ]) {
    await act(async () => { button(view).click() })
    await act(async () => { button(action).click() })
    expect(container.textContent).toContain(resource)
    expect(container.textContent).not.toContain('synthetic-private-note')
    expect(container.textContent).not.toContain('local account notes')
    expect([...container.querySelectorAll('button')].map((item) => item.textContent)).not.toContain('Create note')
    if (view === 'Providers') {
      expect(container.textContent).toContain('Key and connection inventories are unavailable')
      expect([...container.querySelectorAll('button')].map((item) => item.textContent)).not.toContain('Check connectivity')
    }
  }
  await act(async () => { button('Logs').click() })
  await act(async () => { button('Clear').click() })
  await act(async () => { button('Execute').click() })
  expect(button('Run')).toBeTruthy()
  expect(storage.get(INVENTORY_STORAGE_KEY)).toBe(historical)
  expect(getItem).not.toHaveBeenCalledWith(INVENTORY_STORAGE_KEY)
  expect(setItem.mock.calls.some(([key]) => key === INVENTORY_STORAGE_KEY)).toBe(false)
  expect(removeItem).not.toHaveBeenCalledWith(INVENTORY_STORAGE_KEY)
})

it('keeps configuration saving unavailable on Linux after opening a file', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'inspect_environment') return { runtime: 'linux', node: null, npm: null, neurolink: null, wsl_distributions: [] }
    if (command === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (command === 'list_config_files') return ['/synthetic/config.json']
    if (command === 'read_config') return { path: '/synthetic/config.json', content: '{}' }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { root.unmount() })
  root = createRoot(container)
  await act(async () => { root.render(<App />) })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  expect(button('Save with backup').disabled).toBe(true)
  expect(container.textContent).toContain('Saving Linux configuration is unavailable')
  expect(container.textContent).toContain('concurrent')
  await act(async () => { button('Save with backup').click() })
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'write_config')).toBe(false)
})

it('reports failed individual environment probes without claiming software is absent', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'inspect_environment') return {
      runtime: 'windows', node: 'v22.0.0', npm: null, neurolink: null,
      wsl_distributions: [],
      issues: { npm: 'npm probe failed', neurolink: 'NeuroLink probe failed: api_key=fixture' },
    }
    if (command === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Refresh').click() })
  const statuses = [...container.querySelectorAll('.status-grid strong')].map((element) => element.textContent)
  expect(statuses).toEqual(['v22.0.0', 'Unknown', 'Unknown'])
  expect(container.textContent).toContain('npm probe failed')
  expect(container.textContent).toContain('NeuroLink probe failed')
  expect(container.textContent).not.toContain('api_key=fixture')
  expect(container.textContent).not.toContain('Not installed')
  expect(button('Install').disabled).toBe(true)
  expect(button('Update').disabled).toBe(true)
})

it('keeps advanced command controls out of primary management workflows', async () => {
  for (const view of ['Installation', 'Providers', 'Configuration', 'Users & accounts', 'Models', 'Logs']) {
    await act(async () => { button(view).click() })
    expect(container.querySelector('label[for="command"]')).toBeNull()
  }
  await act(async () => { button('Execute').click() })
  expect(container.querySelector('label[for="command"]')?.textContent).toBe('Advanced command')
})

it.each([
  ['Providers', 'Discover providers', 'discover_providers',
    'NeuroLink Supported AI Providers\n│ New Provider │\n│ Setup: neurolink setup --provider new │',
    'NeuroLink Supported AI Providers\n│ Old Provider │\n│ Setup: neurolink setup --provider old │',
    'New Provider', 'Old Provider'],
  ['Models', 'Load model registry', 'discover_models',
    '[{"id":"new","name":"New Model","provider":"synthetic","aliases":[]}]',
    '[{"id":"old","name":"Old Model","provider":"synthetic","aliases":[]}]',
    'New Model', 'Old Model'],
])('keeps the newest %s result when an older request succeeds', async (view, action, command, latest, old, latestName, oldName) => {
  let resolveOld!: (value: string) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name !== command) throw new Error(`Unexpected synthetic IPC: ${name}`)
    calls += 1
    return calls === 1 ? new Promise<string>((resolve) => { resolveOld = resolve }) : latest
  })
  await act(async () => { button(view).click() })
  await act(async () => { button(action).click() })
  await act(async () => { button(action).click() })
  expect(container.textContent).toContain(latestName)
  await act(async () => { resolveOld(old) })
  expect(container.textContent).toContain(latestName)
  expect(container.textContent).not.toContain(oldName)
})

it.each([
  ['Providers', 'Discover providers', 'discover_providers',
    'NeuroLink Supported AI Providers\n│ New Provider │\n│ Setup: neurolink setup --provider new │', 'New Provider'],
  ['Models', 'Load model registry', 'discover_models',
    '[{"id":"new","name":"New Model","provider":"synthetic","aliases":[]}]', 'New Model'],
])('keeps the newest %s result when an older request fails', async (view, action, command, latest, latestName) => {
  let rejectOld!: (error: Error) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name !== command) throw new Error(`Unexpected synthetic IPC: ${name}`)
    calls += 1
    return calls === 1 ? new Promise<string>((_, reject) => { rejectOld = reject }) : latest
  })
  await act(async () => { button(view).click() })
  await act(async () => { button(action).click() })
  await act(async () => { button(action).click() })
  expect(container.textContent).toContain(latestName)
  await act(async () => { rejectOld(new Error('older synthetic failure')) })
  expect(container.textContent).toContain(latestName)
  expect(container.textContent).not.toContain('older synthetic failure')
})

it('keeps the latest environment when an older refresh finishes later', async () => {
  let resolveOld!: (value: unknown) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name !== 'inspect_environment') throw new Error(`Unexpected synthetic IPC: ${name}`)
    calls += 1
    return calls === 1
      ? new Promise((resolve) => { resolveOld = resolve })
      : { runtime: 'windows', node: 'new-node', npm: null, neurolink: null, wsl_distributions: [] }
  })
  await act(async () => { button('Refresh').click() })
  await act(async () => { button('Refresh').click() })
  expect(container.textContent).toContain('new-node')
  await act(async () => {
    resolveOld({ runtime: 'windows', node: 'old-node', npm: null, neurolink: null, wsl_distributions: [] })
  })
  expect(container.textContent).toContain('new-node')
  expect(container.textContent).not.toContain('old-node')
})

it('clears stale environment data when the latest refresh fails', async () => {
  expect(container.textContent).toContain('synthetic')
  vi.mocked(invoke).mockRejectedValue(new Error('synthetic inspection failure'))
  await act(async () => { button('Refresh').click() })
  expect(container.textContent).toContain('synthetic inspection failure')
  expect(container.textContent).toContain('Unknown runtime')
  expect(container.textContent).not.toContain('Not installed')
  expect(button('Update').disabled).toBe(true)
})

it('does not show an old runtime inspection after changing distributions', async () => {
  let resolveOld!: (value: unknown) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (name !== 'inspect_environment') throw new Error(`Unexpected synthetic IPC: ${name}`)
    calls += 1
    return calls === 1
      ? new Promise((resolve) => { resolveOld = resolve })
      : { runtime: 'wsl', node: 'new-distro-node', npm: null, neurolink: null, wsl_distributions: [] }
  })
  await act(async () => { button('Refresh').click() })
  const input = container.querySelector<HTMLInputElement>('#distro')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'SyntheticDistro')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain('new-distro-node')
  await act(async () => {
    resolveOld({ runtime: 'windows', node: 'old-native-node', npm: null, neurolink: null, wsl_distributions: [] })
  })
  expect(container.textContent).toContain('new-distro-node')
  expect(container.textContent).not.toContain('old-native-node')
})
