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
