// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import App from '../App'
import { ACCOUNT_CHANGES_UNAVAILABLE } from './accounts'

const forced = vi.hoisted(() => ({ buttons: false }))

// Force React's disabled prop, not just the DOM attribute: React itself otherwise
// suppresses clicks on disabled buttons before the action handler can be tested.
function forceButton(type: unknown, props: unknown) {
  if (!props || typeof props !== 'object') return props
  const label = 'children' in props ? props.children : undefined
  return forced.buttons && type === 'button' && typeof label === 'string' &&
    ['Enable', 'Disable', 'Remove', 'Import existing Codex login (unavailable)'].includes(label)
    ? { ...props, disabled: false }
    : props
}

vi.mock('react/jsx-runtime', async (importOriginal) => {
  const runtime = await importOriginal<typeof import('react/jsx-runtime')>()
  return {
    ...runtime,
    jsx: (type: Parameters<typeof runtime.jsx>[0], props: Record<string, unknown>, key?: string) =>
      runtime.jsx(type, forceButton(type, props), key),
    jsxs: (type: Parameters<typeof runtime.jsxs>[0], props: Record<string, unknown>, key?: string) =>
      runtime.jsxs(type, forceButton(type, props), key),
  }
})

vi.mock('react/jsx-dev-runtime', async (importOriginal) => {
  const runtime = await importOriginal<typeof import('react/jsx-dev-runtime')>()
  return {
    ...runtime,
    jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => {
      args[1] = forceButton(args[0], args[1])
      return runtime.jsxDEV(...args)
    },
  }
})

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))

describe('rendered account safety', () => {
  let container: HTMLDivElement
  let root: Root
  let storage: Map<string, string>
  const installation = {
    runtime: { kind: 'windows_native' as const }, node: 'C:\\synthetic\\node.exe',
    package: 'C:\\synthetic\\package', entry: 'C:\\synthetic\\package\\cli.js',
    name: '@juspay/neurolink', version: '13.20.6',
  }

  function button(label: string): HTMLButtonElement {
    const found = [...container.querySelectorAll('button')].find((item) => item.textContent === label)
    if (!found) throw new Error(`Missing button: ${label}`)
    return found
  }

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    // Explicit synthetic storage also avoids Node's optional on-disk storage.
    storage = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value) },
      removeItem: (key: string) => { storage.delete(key) },
    })
    forced.buttons = false
    vi.mocked(invoke).mockReset()
    vi.mocked(invoke).mockImplementation(async (command) => {
      if (command === 'inspect_environment') {
        return { runtime: 'windows', node: 'synthetic', npm: 'synthetic', neurolink: '13.20.6 synthetic', wsl_distributions: [] }
      }
      if (command === 'discover_cli') return 'Commands:\n  auth  Authentication\n  generate  Generate'
      if (command === 'inspect_installation') return { status: 'found', ...installation }
      if (command === 'verify_execution_installation') return installation
      if (command === 'inspect_account_store') return {
        status: 'found', path: 'C:\\synthetic\\tokens.json', schemaVersion: '2.0', encoding: 'plain-json',
        rows: [{ key: 'codex:synthetic', hasAccessToken: true, disabled: null, expiresAt: null }],
      }
      throw new Error(`Unexpected synthetic IPC: ${command}`)
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    await act(async () => { root.render(<App />) })
    for (const [id, value] of [['installation-node', installation.node], ['installation-package', installation.package]]) {
      const field = container.querySelector<HTMLInputElement>(`#${id}`)!
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
        field.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    await act(async () => { button('Inspect installation').click() })
    await act(async () => { button('Use this installation').click() })
    await act(async () => { button('Users & accounts').click() })
    await act(async () => { button('Read account store').click() })
    expect(container.textContent).toContain('codex:synthetic')
    expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'inspect_account_store')).toBe(true)
    for (const label of ['Enable', 'Disable', 'Remove', 'Import existing Codex login (unavailable)']) {
      expect(button(label).disabled).toBe(true)
    }
    expect(container.textContent).toContain(ACCOUNT_CHANGES_UNAVAILABLE)
    expect(container.textContent).toContain('separate advanced runner')
    vi.mocked(invoke).mockClear()
  })

  afterEach(async () => {
    await act(async () => { root?.unmount() })
    container?.remove()
    forced.buttons = false
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  })

  async function expectBlocked(action: () => void) {
    const storageBefore = [...storage]
    await act(async () => { action() })
    // Stronger than checking just run_cli: no IPC or success-log writes at all.
    expect(invoke).not.toHaveBeenCalled()
    expect(window.confirm).not.toHaveBeenCalled()
    expect([...storage]).toEqual(storageBefore)
    expect(container.querySelector('.inventory-view [role="status"]')?.textContent)
      .toBe(ACCOUNT_CHANGES_UNAVAILABLE)
  }

  it.each(['Enable', 'Disable', 'Remove', 'Import existing Codex login (unavailable)'])(
    'refuses a forced %s button without IPC or false success',
    async (label) => {
      forced.buttons = true
      await act(async () => { root.render(<App />) })
      expect(button(label).disabled).toBe(false)
      await expectBlocked(() => { button(label).click() })
    },
  )

  it('keeps read-only refresh and the separate advanced runner available', async () => {
    await act(async () => { button('Read account store').click() })
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(vi.mocked(invoke).mock.calls[0]?.[0]).toBe('inspect_account_store')
    expect(container.textContent).toContain('1 stored account entries read.')
    await act(async () => { button('Execute').click() })
    await act(async () => { button('Discover commands').click() })
    expect(button('Run').disabled).toBe(false)
  })
})
