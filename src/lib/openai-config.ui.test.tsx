// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import App from '../App'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))

let root: Root
let container: HTMLDivElement
let storage: Map<string, string>
const key = 'sk-' + 'abcdefghijklmnopqrst'

function button(name: string) {
  const element = [...container.querySelectorAll('button')].find((item) => item.textContent === name)
  if (!element) throw new Error(`Missing button: ${name}`)
  return element
}

async function setValue(label: string, value: string) {
  const element = container.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)
  if (!element) throw new Error(`Missing input: ${label}`)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value) },
    removeItem: (key: string) => { storage.delete(key) },
  })
  vi.mocked(invoke).mockReset()
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_environment') return { runtime: 'windows', node: null, npm: null, neurolink: null, wsl_distributions: [] }
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (name === 'create_openai_env') return null
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => { root.render(<App />) })
  await act(async () => { button('Configuration').click() })
})

afterEach(async () => {
  await act(async () => { root.unmount() })
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
})

it('creates an explicitly targeted configuration with masked input and no local log of credentials', async () => {
  const keyInput = container.querySelector<HTMLInputElement>('[aria-label="OpenAI API key"]')
  expect(keyInput?.type).toBe('password')
  await setValue('OpenAI target directory', '/synthetic/project')
  await setValue('OpenAI API key', key)
  await setValue('OpenAI model', 'synthetic-model')
  expect(container.textContent).toContain('environment')
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(invoke).toHaveBeenCalledWith('create_openai_env', {
    request: { directory: '/synthetic/project', api_key: key, model: 'synthetic-model', distro: null },
  })
  expect(container.textContent).not.toContain(key)
  expect(JSON.stringify([...storage.entries()])).not.toContain(key)
})

it('imports supported fields without writing until creation is requested', async () => {
  const input = container.querySelector<HTMLInputElement>('[aria-label="Import OpenAI dotenv"]')
  expect(input).not.toBeNull()
  const file = { text: async () => `OPENAI_API_KEY=${key}\nOPENAI_MODEL=gpt-4o\n` }
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => { input!.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(container.querySelector<HTMLInputElement>('[aria-label="OpenAI API key"]')?.value).toBe(key)
  expect(container.querySelector<HTMLInputElement>('[aria-label="OpenAI model"]')?.value).toBe('gpt-4o')
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'create_openai_env')).toBe(false)
  await setValue('OpenAI target directory', '/synthetic/project')
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(invoke).toHaveBeenCalledWith('create_openai_env', {
    request: { directory: '/synthetic/project', api_key: key, model: 'gpt-4o', distro: null },
  })
})

it('rejects invalid input without requesting a write', async () => {
  await setValue('OpenAI target directory', '/synthetic/project')
  await setValue('OpenAI API key', 'invalid')
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(container.textContent).toContain('API key')
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'create_openai_env')).toBe(false)
})

it('disables creation for WSL and explains the platform limitation', async () => {
  const distro = container.querySelector<HTMLInputElement>('#distro')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(distro, 'synthetic-wsl')
    distro.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(button('Create OpenAI configuration').disabled).toBe(true)
  expect(container.textContent).toContain('native Windows')
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'create_openai_env')).toBe(false)
})

it('prevents a second creation and context changes while a request is pending', async () => {
  let resolve!: () => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'create_openai_env') return new Promise<void>((done) => { resolve = done })
    if (name === 'inspect_environment') return { runtime: 'windows', node: null, npm: null, neurolink: null, wsl_distributions: [] }
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error('Unexpected synthetic IPC')
  })
  await setValue('OpenAI target directory', 'C:\\synthetic\\project')
  await setValue('OpenAI API key', key)
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(button('Create OpenAI configuration').disabled).toBe(true)
  expect(container.querySelector<HTMLInputElement>('#distro')!.disabled).toBe(true)
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(vi.mocked(invoke).mock.calls.filter(([name]) => name === 'create_openai_env')).toHaveLength(1)
  await act(async () => { resolve() })
  expect(container.querySelector<HTMLInputElement>('[aria-label="OpenAI API key"]')!.value).toBe('')
})

it('ignores a delayed import after changing the runtime', async () => {
  let resolve!: (text: string) => void
  const input = container.querySelector<HTMLInputElement>('[aria-label="Import OpenAI dotenv"]')!
  Object.defineProperty(input, 'files', {
    configurable: true, value: [{ size: 40, text: () => new Promise<string>((done) => { resolve = done }) }],
  })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  const distro = container.querySelector<HTMLInputElement>('#distro')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(distro, 'synthetic-wsl')
    distro.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => { resolve(`OPENAI_API_KEY=${key}\n`) })
  expect(container.querySelector<HTMLInputElement>('[aria-label="OpenAI API key"]')!.value).toBe('')
})

it('redacts a key echoed by an IPC error from the visible status and stored logs', async () => {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'create_openai_env') throw new Error(`synthetic failure ${key}`)
    if (name === 'inspect_environment') return { runtime: 'windows', node: null, npm: null, neurolink: null, wsl_distributions: [] }
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error('Unexpected synthetic IPC')
  })
  await setValue('OpenAI target directory', 'C:\\synthetic\\project')
  await setValue('OpenAI API key', key)
  await act(async () => { button('Create OpenAI configuration').click() })
  expect(container.textContent).toContain('Creation failed')
  expect(container.textContent).not.toContain(key)
  expect(JSON.stringify([...storage.entries()])).not.toContain(key)
})
