// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import App from '../App'
import { INVENTORY_STORAGE_KEY } from './domain'
import { parseInstallationOutcome } from './installation'
import ProviderCatalogView from '../ProviderCatalogView'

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

const catalogueCandidate = {
  runtime: { kind: 'windows_native' as const }, node: 'C:\\selected\\node.exe',
  package: 'C:\\selected\\package', entry: 'C:\\selected\\package\\cli.js',
  name: '@juspay/neurolink', version: '13.20.6',
}
function catalogueResponse() {
  return { source: 'verified_declarative_snapshot', installation: catalogueCandidate,
    catalog: { package_version: '13.20.6', providers: Array.from({ length: 25 }, (_, index) => ({
      id: `fixture-${index}`, display_name: 'Same provider name', aliases: [`alias-${index}`],
      source_kind: 'descriptor', credentials_key: `fixture${index}`,
      env_vars: { extraRequiredFallbacks: ['FIXTURE_FILE', ['FIXTURE_EMAIL', 'FIXTURE_KEY']],
        extraRequired: ['FIXTURE_REGION', 'FIXTURE_PROJECT'] },
      wire: 'openai-chat', local_runtime: false, inference_kinds: null,
      credentials_resolved_externally: false, notes: {},
    })) } }
}

function accountStoreResponse(path = 'C:\\selected-home\\.neurolink\\tokens.json') {
  return { status: 'found', path, schemaVersion: '2.0', encoding: 'utf8-obfuscation',
    rows: Array.from({ length: 25 }, (_, index) => ({
      key: index === 0 ? 'openai:<script>literal</script>' : `account-${index}`,
      hasAccessToken: index !== 1, disabled: index === 0 ? null : false,
      expiresAt: index === 0 ? 9e20 : null,
    })) }
}

async function prepareAccountStore() {
  vi.mocked(invoke).mockImplementation(async (name, args) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'verify_execution_installation') return catalogueCandidate
    if (name === 'inspect_account_store') {
      const request = args && typeof args === 'object' && 'request' in args ? args.request : null
      const file = request && typeof request === 'object' && 'file' in request ? request.file : null
      return accountStoreResponse(typeof file === 'string' ? file : undefined)
    }
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await act(async () => { button('Installation').click() })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  await act(async () => { button('Use this installation').click() })
  await act(async () => { button('Users & accounts').click() })
}

it('reads source-qualified account metadata with search and pagination, without SDK account listing', async () => {
  await act(async () => { button('Users & accounts').click() })
  expect(button('Read account store').disabled).toBe(true)
  await prepareAccountStore()
  vi.mocked(invoke).mockClear()
  await act(async () => { button('Read account store').click() })
  expect(invoke).toHaveBeenCalledExactlyOnceWith('inspect_account_store', {
    request: { installation: catalogueCandidate, file: null },
  })
  const table = container.querySelector('[aria-label="Stored account metadata"]')
  expect(table?.querySelectorAll('tbody tr')).toHaveLength(10)
  expect(table?.textContent).toContain('openai:<script>literal</script>')
  expect(table?.querySelector('script')).toBeNull()
  expect(table?.textContent).toContain(String(9e20))
  expect(table?.textContent).toContain('Not reported')
  expect(container.textContent).toContain('C:\\selected-home\\.neurolink\\tokens.json')
  expect(container.textContent).toContain('UTF-8 obfuscation')
  expect(container.textContent).not.toContain('No authenticated accounts found')
  await act(async () => { button('Next accounts').click() })
  expect(table?.textContent).toContain('account-10')
  await setRankingField('account-store-search', 'account-24')
  expect(table?.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(table?.textContent).toContain('account-24')
  await setRankingField('account-store-file', 'C:\\custom\\tokens.json')
  expect(container.querySelector('[aria-label="Stored account metadata"]')).toBeNull()
  await act(async () => { button('Read account store').click() })
  expect(invoke).toHaveBeenLastCalledWith('inspect_account_store', {
    request: { installation: catalogueCandidate, file: 'C:\\custom\\tokens.json' },
  })
  expect(container.textContent).toContain('C:\\custom\\tokens.json')
  expect(storage.get(INVENTORY_STORAGE_KEY)).toBe(historical)
})

it('retains pending account inspection across navigation and suppresses results after context changes', async () => {
  await prepareAccountStore()
  let finish!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_account_store') return new Promise((resolve) => { finish = resolve })
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await act(async () => { button('Read account store').click() })
  expect(button('Read account store').disabled).toBe(true)
  expect(container.querySelector('#account-store-file')?.matches(':disabled')).toBe(true)
  await act(async () => { button('Models').click() })
  await act(async () => { button('Users & accounts').click() })
  expect(button('Read account store').disabled).toBe(true)
  await setRankingField('cwd', 'changed-account-context')
  await act(async () => { finish(accountStoreResponse()) })
  expect(container.querySelector('[aria-label="Stored account metadata"]')).toBeNull()
  expect(container.textContent).not.toContain('C:\\selected-home\\.neurolink\\tokens.json')
})

it('distinguishes missing account stores from private failures and never repairs through the SDK', async () => {
  await prepareAccountStore()
  vi.mocked(invoke).mockResolvedValue({ status: 'missing', path: 'C:\\absent\\tokens.json' })
  await act(async () => { button('Read account store').click() })
  expect(container.textContent).toContain('Account store is missing')
  expect(container.querySelector('[aria-label="Stored account metadata"]')).toBeNull()
  vi.mocked(invoke).mockResolvedValue({ ...accountStoreResponse(), token: 'fixture-private-store' })
  await act(async () => { button('Read account store').click() })
  expect(container.textContent).toContain('Account-store inspection failed')
  expect(container.textContent).not.toContain('fixture-private-store')
  expect(container.textContent).not.toContain('Account store is missing')
  expect(container.textContent).not.toContain('No authenticated accounts found')
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'discover_accounts' || name === 'run_cli')).toBe(false)
  await act(async () => { button('Logs').click() })
  expect(container.querySelector('.logs-view')?.textContent).not.toContain('fixture-private-store')
})

async function prepareTextGeneration() {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'verify_execution_installation') return catalogueCandidate
    if (name === 'discover_models') return JSON.stringify([
      { id: 'text-model', name: 'Text Model', provider: 'openai', aliases: [], category: 'general' },
      { id: 'image-model', name: 'Image Model', provider: 'openai', aliases: [], category: 'image' },
    ])
    if (name === 'run_cli') {
      emitGenerationLine('{"content":"Readable <script>not markup</script>","provider":"openai","model":"text-model","apiKey":"fixture-private-metadata"}')
      return { cancelled: false, exitCode: 0, error: null }
    }
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  await act(async () => { button('Use this installation').click() })
  await act(async () => { button('Generate').click() })
  await act(async () => { button('Load generation models').click() })
  const option = [...container.querySelectorAll<HTMLOptionElement>('#generation-model option')]
    .find((item) => item.textContent?.startsWith('Text Model'))
  if (!option) throw new Error('Missing text model choice')
  await setRankingField('generation-model', option.value)
  await setRankingField('generation-prompt', '--output=outside\nLiteral prompt')
}

function emitGenerationLine(text: string) {
  const handler = vi.mocked(listen).mock.calls.at(-1)?.[1]
  if (!handler) throw new Error('Missing generation output listener')
  handler({ event: 'synthetic', id: 1, payload: { stream: 'stdout', text } })
}

it('generates through named controls and confirmation with exact selected literal inputs, not Execute', async () => {
  await prepareTextGeneration()
  expect(container.querySelector('#generation-model')?.textContent).not.toContain('Image Model')
  vi.mocked(invoke).mockClear()
  vi.mocked(window.confirm).mockReturnValueOnce(false)
  await act(async () => { button('Generate content').click() })
  expect(vi.mocked(invoke)).not.toHaveBeenCalled()
  await act(async () => { button('Generate content').click() })
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('run_cli', expect.objectContaining({
    request: expect.objectContaining({
      installation: catalogueCandidate,
      args: expect.arrayContaining(['generate', '--input=--output=outside\nLiteral prompt', '--format=json', '--disableTools', '--disableInternalFallback']),
    }),
  }))
  expect(container.querySelector('[aria-label="Generated content"]')?.textContent).toBe('Readable <script>not markup</script>')
  expect(container.querySelector('[aria-label="Generated content"] script')).toBeNull()
  expect(container.querySelector('[aria-label="Generation result"]')?.textContent).not.toContain('fixture-private-metadata')
  expect(container.querySelector('h1')?.textContent).toBe('Generate')
  await act(async () => { button('Models').click() })
  await act(async () => { button('Generate').click() })
  expect(container.querySelector('[aria-label="Generated content"]')).not.toBeNull()
  await act(async () => { button('Execute').click() })
  expect(container.querySelector<HTMLTextAreaElement>('#arguments')?.value).not.toContain('Literal prompt')
  await setRankingField('cwd', 'new-generation-context')
  expect(container.querySelector('[aria-label="Generated content"]')).toBeNull()
})

it('does not turn malformed private generation output into a success or log the prompt', async () => {
  await prepareTextGeneration()
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name !== 'run_cli') throw new Error(`Unexpected synthetic IPC: ${name}`)
    emitGenerationLine('fixture-private-generation-response')
    return { cancelled: false, exitCode: 0, error: null }
  })
  await act(async () => { button('Generate content').click() })
  expect(container.querySelector('[aria-label="Generated content"]')).toBeNull()
  expect(container.textContent).not.toContain('fixture-private-generation-response')
  expect(container.textContent).toContain('Generation failed or result unavailable.')
  await act(async () => { button('Logs').click() })
  expect(container.querySelector('.logs-view')?.textContent).not.toContain('Literal prompt')
  expect(container.querySelector('.logs-view')?.textContent).not.toContain('fixture-private-generation-response')
})

it('retains a running generation across navigation and distinguishes cancellation', async () => {
  await prepareTextGeneration()
  let finish!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'run_cli') return new Promise((resolve) => { finish = resolve })
    if (name === 'cancel_cli') return true
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await act(async () => { button('Generate content').click() })
  expect(button('Generate content').disabled).toBe(true)
  expect(container.querySelector<HTMLInputElement>('#cwd')?.disabled).toBe(true)
  await act(async () => { button('Models').click() })
  await act(async () => { button('Generate').click() })
  await act(async () => { button('Cancel generation').click() })
  await act(async () => { finish({ cancelled: true, exitCode: null, error: null }) })
  expect(container.textContent).toContain('Generation cancelled.')
  expect(container.querySelector('[aria-label="Generated content"]')).toBeNull()
  expect(container.querySelector<HTMLTextAreaElement>('#generation-prompt')?.value).toContain('Literal prompt')
})

it('activates the inspected target without running CLI and carries it into model actions', async () => {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'verify_execution_installation') return catalogueCandidate
    if (name === 'discover_models') return '[]'
    if (['resolve_model', 'compare_models', 'search_models', 'recommend_model', 'discover_model_statistics'].includes(name)) return '{}'
    if (name === 'inspect_account_store') return { status: 'missing', path: 'C:\\selected-home\\.neurolink\\tokens.json' }
    if (name === 'discover_providers') return 'NeuroLink Supported AI Providers'
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (name === 'run_cli') return { cancelled: false, exitCode: 0, error: null }
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  vi.mocked(invoke).mockClear()
  await act(async () => { button('Use this installation').click() })
  expect(vi.mocked(invoke).mock.calls).toEqual([['verify_execution_installation', { request: catalogueCandidate }]])
  await act(async () => { button('Models').click() })
  await act(async () => { button('Load model registry').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('discover_models', { request: {
    executable: null, args: [], cwd: null, distro: null, installation: catalogueCandidate,
  } })
  await setRankingField('model-reference', 'fastest')
  await act(async () => { button('Resolve model').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('resolve_model', {
    request: { executable: null, args: [], cwd: null, distro: null, installation: catalogueCandidate },
    model: 'fastest',
  })
  await setRankingField('comparison-reference', 'fastest')
  await act(async () => { button('Add model').click() })
  for (const [label, name] of [
    ['Registry stats', 'discover_model_statistics'], ['Compare selected models', 'compare_models'],
    ['Search model rankings', 'search_models'], ['Recommend a model', 'recommend_model'],
  ]) {
    await act(async () => { button(label).click() })
    expect(vi.mocked(invoke)).toHaveBeenLastCalledWith(name, expect.objectContaining({
      request: { executable: null, args: [], cwd: null, distro: null, installation: catalogueCandidate },
    }))
  }
  await act(async () => { button('Providers').click() })
  await act(async () => { button('Discover providers').click() })
  await act(async () => { button('Users & accounts').click() })
  await act(async () => { button('Read account store').click() })
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('discover_providers', {
    request: { executable: null, args: [], cwd: null, distro: null, installation: catalogueCandidate },
  })
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('inspect_account_store', {
    request: { installation: catalogueCandidate, file: null },
  })
  await act(async () => { button('Execute').click() })
  expect(button('Run').disabled).toBe(true)
  await act(async () => { button('Discover commands').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('discover_cli', {
    request: { executable: null, args: [], cwd: null, distro: null, installation: catalogueCandidate },
  })
  await act(async () => { button('Run').click() })
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('run_cli', expect.objectContaining({
    request: expect.objectContaining({ installation: catalogueCandidate, args: ['generate', 'Hello from NeuroLink GUI'] }),
  }))
  await act(async () => { button('Installation').click() })
  await setRankingField('installation-node', 'C:\\changed\\node.exe')
  await act(async () => { button('Models').click() })
  expect(button('Load model registry').disabled).toBe(true)
  expect(container.querySelector('[aria-label="Resolved model details"]')).toBeNull()
})

it('discards pending activation after path changes and never falls back after private failure', async () => {
  let resolveOld!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'verify_execution_installation') return new Promise((resolve) => { resolveOld = resolve })
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  vi.mocked(invoke).mockClear()
  await act(async () => { button('Use this installation').click() })
  expect(button('Use this installation').disabled).toBe(true)
  await setRankingField('installation-package', 'C:\\changed\\package')
  await act(async () => { resolveOld(catalogueCandidate) })
  await act(async () => { button('Models').click() })
  expect(button('Load model registry').disabled).toBe(true)
  await act(async () => { button('Installation').click() })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  vi.mocked(invoke).mockRejectedValue(new Error('fixture-private-activation'))
  await act(async () => { button('Use this installation').click() })
  expect(container.textContent).toContain('Installation activation failed. Inspect the installation and retry.')
  expect(container.textContent).not.toContain('fixture-private-activation')
  await act(async () => { button('Models').click() })
  expect(button('Load model registry').disabled).toBe(true)
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'discover_cli' || name === 'run_cli')).toBe(false)
  vi.mocked(invoke).mockResolvedValue('Commands:\n  generate  Generate')
  vi.mocked(invoke).mockClear()
  await act(async () => { button('Installation').click() })
  await act(async () => { button('Use detected CLI').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('discover_cli', {
    request: { executable: null, args: [], cwd: null, distro: null },
  })
  await act(async () => { button('Models').click() })
  expect(button('Load model registry').disabled).toBe(false)
})

it('binds the inspected canonical candidate to Providers across navigation without CLI fallback', async () => {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'discover_provider_catalog') return catalogueResponse()
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', 'C:\\alias\\node.exe')
  await setRankingField('installation-package', 'C:\\alias\\package')
  await act(async () => { button('Inspect installation').click() })
  await act(async () => { button('Providers').click() })
  await act(async () => { button('Load provider catalogue').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('discover_provider_catalog', { request: {
    runtime: catalogueCandidate.runtime, node: catalogueCandidate.node, package: catalogueCandidate.package,
  } })
  expect(container.querySelector('[aria-label="Provider catalogue"]')).not.toBeNull()
  expect(container.textContent).toContain('not configured connections')
  await act(async () => { button('Installation').click() })
  expect(container.querySelector<HTMLInputElement>('#installation-node')?.value).toBe(catalogueCandidate.node)
  await setRankingField('installation-package', 'C:\\different\\package')
  await act(async () => { button('Providers').click() })
  expect(button('Load provider catalogue').disabled).toBe(true)
  await act(async () => { button('Logs').click() })
  expect(container.textContent).toContain('Provider catalogue source verified.')
  expect(container.textContent).not.toContain(catalogueCandidate.package)
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'run_cli' || name === 'discover_providers')).toBe(false)
})

it('invalidates an in-flight bound catalogue when the selected distribution changes', async () => {
  let resolveOld!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return { status: 'found', ...catalogueCandidate }
    if (name === 'discover_provider_catalog') return new Promise((resolve) => { resolveOld = resolve })
    if (name === 'inspect_environment') return { runtime: 'wsl', node: 'synthetic', npm: 'synthetic',
      neurolink: 'synthetic', wsl_distributions: [] }
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', catalogueCandidate.node)
  await setRankingField('installation-package', catalogueCandidate.package)
  await act(async () => { button('Inspect installation').click() })
  await act(async () => { button('Providers').click() })
  await act(async () => { button('Load provider catalogue').click() })
  await setRankingField('distro', 'Different WSL')
  await act(async () => { resolveOld(catalogueResponse()) })
  expect(container.querySelector('[aria-label="Provider catalogue"]')).toBeNull()
  expect(button('Load provider catalogue').disabled).toBe(true)
  expect(container.textContent).not.toContain('Same provider name')
})

it('loads selected source contracts with search, paging, unique choices and grouped requirements', async () => {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'discover_provider_catalog') return catalogueResponse()
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await act(async () => { root.render(<ProviderCatalogView candidate={catalogueCandidate} disabled={false} />) })
  await act(async () => { button('Load provider catalogue').click() })
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('discover_provider_catalog', { request: {
    runtime: catalogueCandidate.runtime, node: catalogueCandidate.node, package: catalogueCandidate.package,
  } })
  expect(container.querySelectorAll('[aria-label="Provider catalogue"] tbody tr')).toHaveLength(10)
  const choices = [...container.querySelectorAll<HTMLOptionElement>('#provider-catalog-selection option')]
  expect(choices).toHaveLength(25)
  expect(new Set(choices.map((choice) => choice.textContent)).size).toBe(25)
  await act(async () => { button('Next providers').click() })
  await act(async () => { button('Next providers').click() })
  expect(container.querySelectorAll('[aria-label="Provider catalogue"] tbody tr')).toHaveLength(5)
  await setRankingField('provider-catalog-selection', 'fixture-24')
  expect(container.querySelector('[aria-label="Provider contract details"]')?.textContent).toContain('fixture24')
  expect(container.textContent).toContain('FIXTURE_FILE OR (FIXTURE_EMAIL + FIXTURE_KEY)')
  expect(container.textContent).toContain('FIXTURE_REGION + FIXTURE_PROJECT')
  await setRankingField('provider-catalog-search', 'alias-24')
  expect(container.querySelectorAll('[aria-label="Provider catalogue"] tbody tr')).toHaveLength(1)
  expect(container.textContent).toContain('not configured connections')
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'run_cli')).toBe(false)
})

it('disables pending catalogue loads and rejects stale, mismatched and private responses', async () => {
  let resolveOld!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async () => new Promise((resolve) => { resolveOld = resolve }))
  await act(async () => { root.render(<ProviderCatalogView candidate={catalogueCandidate} disabled={false} />) })
  await act(async () => { button('Load provider catalogue').click() })
  expect(button('Load provider catalogue').disabled).toBe(true)
  await act(async () => { root.render(<ProviderCatalogView candidate={null} disabled={false} />) })
  await act(async () => { resolveOld(catalogueResponse()) })
  expect(container.querySelector('[aria-label="Provider catalogue"]')).toBeNull()
  expect(button('Load provider catalogue').disabled).toBe(true)
  vi.mocked(invoke).mockRejectedValue(new Error('fixture-private source'))
  await act(async () => { root.render(<ProviderCatalogView candidate={catalogueCandidate} disabled={false} />) })
  await act(async () => { button('Load provider catalogue').click() })
  expect(container.textContent).toContain('Provider catalogue could not be loaded')
  expect(container.textContent).not.toContain('fixture-private')
  vi.mocked(invoke).mockResolvedValue({ ...catalogueResponse(), installation: {
    ...catalogueCandidate, package: 'C:\\fixture-private\\different',
  } })
  await act(async () => { button('Load provider catalogue').click() })
  expect(container.querySelector('[aria-label="Provider catalogue"]')).toBeNull()
  expect(container.textContent).not.toContain('fixture-private')
})

it('inspects a named installation candidate without claiming active execution or running the CLI', async () => {
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return {
      status: 'found', runtime: { kind: 'windows_native' },
      node: 'C:\\synthetic\\node.exe', package: 'C:\\synthetic\\package',
      entry: 'C:\\synthetic\\package\\cli.js', name: '@juspay/neurolink', version: '99.0.0',
    }
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', 'C:\\synthetic\\node.exe')
  await setRankingField('installation-package', 'C:\\synthetic\\package')
  await act(async () => { button('Inspect installation').click() })
  expect(container.querySelector('[aria-label="Inspected installation candidate"]')?.textContent).toContain('99.0.0')
  expect(container.textContent).toContain('Inspection alone does not change the CLI execution target.')
  expect(container.textContent).toContain('CLI actions currently use the detected installation.')
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('inspect_installation', {
    selection: { runtime: { kind: 'windows_native' }, node: 'C:\\synthetic\\node.exe', package: 'C:\\synthetic\\package' },
  })
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'run_cli')).toBe(false)
  await setRankingField('installation-package', 'C:\\synthetic\\different-package')
  expect(container.querySelector('[aria-label="Inspected installation candidate"]')).toBeNull()
})

it('disables pending candidate controls and refuses stale or private inspection results on runtime changes', async () => {
  let resolveOld!: (value: unknown) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_installation') return ++calls === 1
      ? new Promise((resolve) => { resolveOld = resolve })
      : { status: 'error', message: 'fixture-private' }
    if (name === 'inspect_environment') return { runtime: 'wsl', node: 'synthetic', npm: 'synthetic', neurolink: 'synthetic', wsl_distributions: [] }
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('installation-node', 'C:\\synthetic\\node.exe')
  await setRankingField('installation-package', 'C:\\synthetic\\package')
  await act(async () => { button('Inspect installation').click() })
  expect(button('Inspect installation').disabled).toBe(true)
  expect(container.querySelector<HTMLInputElement>('#installation-node')?.disabled).toBe(true)
  await setRankingField('distro', 'Synthetic WSL')
  expect(container.querySelector<HTMLInputElement>('#installation-node')?.value).toBe('')
  await setRankingField('installation-node', '/usr/bin/node')
  await setRankingField('installation-package', '/tmp/synthetic')
  await act(async () => { button('Inspect installation').click() })
  await act(async () => { resolveOld({ status: 'found', runtime: { kind: 'windows_native' },
    node: 'old', package: 'old', entry: 'old', name: '@juspay/neurolink', version: 'old' }) })
  expect(container.querySelector('[aria-label="Inspected installation candidate"]')).toBeNull()
  expect(container.textContent).toContain('Unrecognized installation inspection')
  expect(container.textContent).not.toContain('fixture-private')
  expect(vi.mocked(invoke)).toHaveBeenLastCalledWith('inspect_installation', {
    selection: { runtime: { kind: 'wsl', distribution: 'Synthetic WSL' }, node: '/usr/bin/node', package: '/tmp/synthetic' },
  })
})

it('preserves candidate paths when an unchanged WSL selection finishes its environment probe', async () => {
  let resolveEnvironment!: (value: unknown) => void
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'inspect_environment') return new Promise((resolve) => { resolveEnvironment = resolve })
    if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await setRankingField('distro', 'Synthetic WSL')
  await setRankingField('installation-node', '/usr/bin/node')
  await setRankingField('installation-package', '/tmp/synthetic')
  await act(async () => { resolveEnvironment({ runtime: 'wsl', node: 'synthetic', npm: 'synthetic',
    neurolink: 'synthetic', wsl_distributions: [] }) })
  expect(container.querySelector<HTMLInputElement>('#installation-node')?.value).toBe('/usr/bin/node')
  expect(container.querySelector<HTMLInputElement>('#installation-package')?.value).toBe('/tmp/synthetic')
})

it('distinguishes candidate failures and rejects malformed or mismatched runtime metadata', () => {
  for (const [status, message] of [
    ['missing', 'Installation path not found'],
    ['unsupported', 'Runtime is unsupported on this host'],
    ['error', 'Installation inspection failed'],
  ]) {
    expect(parseInstallationOutcome({ status, message }, { kind: 'linux_native' })).toEqual({ status, message })
  }
  const found = { status: 'found', runtime: { kind: 'wsl', distribution: 'Synthetic WSL' },
    node: '/usr/bin/node', package: '/tmp/package', entry: '/tmp/package/cli.js',
    name: '@juspay/neurolink', version: '99.0.0' }
  expect(parseInstallationOutcome(found, { kind: 'wsl', distribution: 'Synthetic WSL' })).toEqual(found)
  for (const changed of [{ entry: null }, { version: '' }, { name: 'other' },
    { runtime: { kind: 'linux_native' } }, { runtime: { kind: 'wsl', distribution: 'Other WSL' } }]) {
    expect(() => parseInstallationOutcome({ ...found, ...changed }, { kind: 'wsl', distribution: 'Synthetic WSL' }))
      .toThrow('Unrecognized installation inspection')
  }
})

it('shows discovered resources without exposing or changing historical notes', async () => {
  expect(button('Install')).toBeTruthy()
  expect([...container.querySelectorAll('nav button')].map((item) => item.textContent)).not.toContain('Keys')
  expect([...container.querySelectorAll('nav button')].map((item) => item.textContent)).not.toContain('Connections')
  for (const [view, action, resource] of [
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

it('opens configuration as masked fields and requires confirmation to reveal values', async () => {
  const contents = '{"providers":{"openai":{"apiKey":"fixture-private","model":"fixture-model"}},"unknown":{"value":"fixture-unknown"}}'
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['/synthetic/config.json']
    if (command === 'read_config') return { path: '/synthetic/config.json', content: contents }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  vi.mocked(window.confirm).mockReturnValue(false)
  await act(async () => { button('Open').click() })
  expect(container.textContent).toContain('providers.openai.apiKey')
  expect(container.textContent).toContain('unknown.value')
  expect(container.textContent).not.toContain('fixture-private')
  expect(container.querySelector('[aria-label="Configuration file content"]')).toBeNull()
  await act(async () => { button('Reveal values').click() })
  expect(container.textContent).not.toContain('fixture-private')
  vi.mocked(window.confirm).mockReturnValue(true)
  await act(async () => { button('Reveal values').click() })
  expect(container.textContent).toContain('fixture-private')
  expect(container.textContent).toContain('fixture-unknown')
  await act(async () => { button('Open').click() })
  expect(container.textContent).not.toContain('fixture-private')
  expect(storage.get(INVENTORY_STORAGE_KEY)).toBe(historical)
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'write_config')).toBe(false)
})

it('keeps the raw editor opt-in and exports the original text only after confirmation', async () => {
  const contents = '{\r\n  "unknown": "fixture-private"\r\n}\r\n'
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['/synthetic/config.json']
    if (command === 'read_config') return { path: '/synthetic/config.json', content: contents }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  vi.mocked(window.confirm).mockReturnValue(false)
  await act(async () => { button('Open raw editor').click() })
  expect(container.querySelector('[aria-label="Configuration file content"]')).toBeNull()
  vi.mocked(window.confirm).mockReturnValue(true)
  await act(async () => { button('Open raw editor').click() })
  expect(container.querySelector<HTMLTextAreaElement>('[aria-label="Configuration file content"]')?.value).toBe(contents.replaceAll('\r\n', '\n'))
  const NativeBlob = globalThis.Blob
  const makeBlob = vi.fn(function (parts: BlobPart[], options?: BlobPropertyBag) { return new NativeBlob(parts, options) })
  vi.stubGlobal('Blob', makeBlob)
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:fixture'), revokeObjectURL: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.mocked(window.confirm).mockReturnValue(false)
  await act(async () => { button('Export file').click() })
  expect(makeBlob).not.toHaveBeenCalled()
  vi.mocked(window.confirm).mockReturnValue(true)
  await act(async () => { button('Export file').click() })
  expect(makeBlob).toHaveBeenCalledWith([contents], { type: 'application/json' })
})

it('inspects paginated MCP declarations as masked literal fields without executing them', async () => {
  const contents = JSON.stringify({ mcpServers: Object.fromEntries(Array.from({ length: 21 }, (_, index) => [
    index === 0 ? 'literal.<script>name</script>' : `server-${index}`,
    { command: 'fixture-private-command', args: ['${UNRESOLVED}'], env: { ['API_KEY']: 'fixture-private-key' }, unknown: true,
      extra: index === 0 ? Object.fromEntries(Array.from({ length: 101 }, (_, field) => [`field${field}`, 'fixture-private'])) : {} },
  ])) })
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['C:\\synthetic\\.mcp-config.json']
    if (command === 'read_config') return { path: 'C:\\synthetic\\.mcp-config.json', content: contents }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  expect(container.querySelectorAll('table[aria-label="Declared MCP servers"] tbody tr')).toHaveLength(10)
  expect(container.querySelector('script')).toBeNull()
  expect(container.textContent).toContain('literal.<script>name</script>')
  await act(async () => { button('Inspect declaration').click() })
  const details = container.querySelector('table[aria-label="MCP declaration fields"]')!
  expect(details).not.toBeNull()
  expect(details.textContent).toContain('env.API_KEY')
  expect(details.textContent).not.toContain('fixture-private')
  expect(details.textContent).not.toContain('${UNRESOLVED}')
  vi.mocked(window.confirm).mockReturnValue(false)
  await act(async () => { button('Reveal values').click() })
  expect(details.textContent).not.toContain('fixture-private')
  vi.mocked(window.confirm).mockReturnValue(true)
  await act(async () => { button('Reveal values').click() })
  expect(details.textContent).toContain('${UNRESOLVED}')
  await act(async () => { button('Next declaration fields').click() })
  expect(details.querySelectorAll('tbody tr')).toHaveLength(5)
  expect(details.textContent).toContain('extra.field100')
  await act(async () => { button('Previous declaration fields').click() })
  await act(async () => { button('Hide values').click(); button('Next servers').click() })
  expect(container.querySelectorAll('table[aria-label="Declared MCP servers"] tbody tr')).toHaveLength(10)
  await act(async () => { button('Next servers').click() })
  expect(container.querySelectorAll('table[aria-label="Declared MCP servers"] tbody tr')).toHaveLength(1)
  await setRankingField('mcp-server-search', 'fixture-private')
  expect(container.textContent).toContain('No matching server declarations.')
  await setRankingField('mcp-server-search', 'server-20')
  expect(container.querySelectorAll('table[aria-label="Declared MCP servers"] tbody tr')).toHaveLength(1)
  expect(container.querySelector('table[aria-label="Declared MCP servers"]')?.textContent).toContain('server-20')
  await act(async () => { button('Open').click() })
  expect(container.querySelector<HTMLInputElement>('#mcp-server-search')?.value).toBe('')
  expect(container.querySelector('table[aria-label="MCP declaration fields"]')).toBeNull()
  expect(container.textContent).not.toContain('fixture-private')
  expect(vi.mocked(invoke).mock.calls.every(([name]) => ['inspect_environment', 'discover_cli', 'list_config_files', 'read_config'].includes(name))).toBe(true)
  expect(storage.get(INVENTORY_STORAGE_KEY)).toBe(historical)
})

it('reports malformed MCP maps and retains invalid entries rather than fabricating connected servers', async () => {
  let contents = '{"mcpServers":[],"other":"fixture-private"}'
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['C:\\synthetic\\.mcp-config.json']
    if (command === 'read_config') return { path: 'C:\\synthetic\\.mcp-config.json', content: contents }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('mcpServers object')
  expect(container.querySelector('table[aria-label="Configuration fields"]')?.textContent).toContain('other')
  expect(container.textContent).not.toContain('fixture-private')
  contents = '{"mcpServers":{"broken":null,"empty":{}}}'
  await act(async () => { button('Open').click() })
  expect(container.querySelector('table[aria-label="Declared MCP servers"]')?.textContent).toContain('Not an object')
  await act(async () => { button('Inspect declaration').click() })
  expect(container.querySelector('table[aria-label="MCP declaration fields"]')?.textContent).toContain('(root)')
  await setRankingField('mcp-server-search', 'empty')
  await act(async () => { button('Inspect declaration').click() })
  expect(container.textContent).toContain('This server declaration has no fields.')
  await act(async () => { button('Close declaration details').click() })
  expect(container.querySelector('[aria-label="Selected MCP declaration"]')).toBeNull()
  contents = '{"mcpServers":{}}'
  await act(async () => { button('Open').click() })
  expect(container.textContent).toContain('This file declares no MCP servers.')
  expect(container.querySelector('table[aria-label="MCP declaration fields"]')).toBeNull()
})

it('keeps every field reachable and searches names rather than hidden values', async () => {
  const contents = JSON.stringify(Object.fromEntries(Array.from({ length: 101 }, (_, index) => [`field${index}`, 'fixture-private'])))
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['/synthetic/config.json']
    if (command === 'read_config') return { path: '/synthetic/config.json', content: contents }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  expect(container.querySelectorAll('table[aria-label="Configuration fields"] tbody tr')).toHaveLength(100)
  await act(async () => { button('Next fields').click() })
  expect(container.querySelectorAll('table[aria-label="Configuration fields"] tbody tr')).toHaveLength(1)
  expect(container.textContent).toContain('field100')
  const search = container.querySelector<HTMLInputElement>('#config-field-search')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'fixture-private')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain('No matching settings.')
  expect(container.textContent).not.toContain('fixture-private')
})

it('inspects an imported file without reading a target or exposing its values', async () => {
  await act(async () => { button('Configuration').click() })
  const input = container.querySelector<HTMLInputElement>('.config-actions input[type="file"]')!
  expect(input.disabled).toBe(false)
  const file = new File([], 'imported.json')
  Object.defineProperty(file, 'text', { value: async () => '{"importedField":"fixture-private"}' })
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(container.textContent).toContain('importedField')
  expect(container.textContent).toContain('Imported file: imported.json')
  expect(container.textContent).not.toContain('fixture-private')
  expect(button('Open raw editor').disabled).toBe(false)
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'read_config' || command === 'write_config')).toBe(false)
})

it('uses the newest imported filename as its source and labels raw edits as a draft', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'list_config_files') return ['/synthetic/.env']
    if (command === 'read_config') return { path: '/synthetic/.env', content: 'OPENAI_MODEL=fixture-model' }
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Configuration').click() })
  await act(async () => { button('Discover files').click() })
  await act(async () => { button('Open').click() })
  await act(async () => { button('Reveal values').click() })
  let resolveOld!: (value: string) => void
  const older = new File([], 'older.yaml')
  Object.defineProperty(older, 'text', { value: () => new Promise<string>((resolve) => { resolveOld = resolve }) })
  let resolveNew!: (value: string) => void
  const newer = new File([], 'newer.json')
  Object.defineProperty(newer, 'text', { value: () => new Promise<string>((resolve) => { resolveNew = resolve }) })
  const input = container.querySelector<HTMLInputElement>('.config-actions input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [older] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  Object.defineProperty(input, 'files', { configurable: true, value: [newer] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
  await act(async () => { resolveOld('oldField: fixture-old') })
  expect(container.textContent).not.toContain('oldField')
  await act(async () => { resolveNew('{"newField":"fixture-private"}') })
  expect(container.textContent).toContain('newField')
  expect(container.textContent).toContain('Imported file: newer.json')
  expect(container.textContent).not.toContain('oldField')
  expect(container.textContent).not.toContain('fixture-private')
  expect(container.querySelector<HTMLInputElement>('[aria-label="Configuration file path"]')?.value).toBe('/synthetic/.env')
  const NativeBlob = globalThis.Blob
  const makeBlob = vi.fn(function (parts: BlobPart[], options?: BlobPropertyBag) { return new NativeBlob(parts, options) })
  vi.stubGlobal('Blob', makeBlob)
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:fixture'), revokeObjectURL: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await act(async () => { button('Export file').click() })
  expect(makeBlob).toHaveBeenCalledWith(['{"newField":"fixture-private"}'], { type: 'application/json' })
  await act(async () => { button('Open raw editor').click() })
  const editor = container.querySelector<HTMLTextAreaElement>('[aria-label="Configuration file content"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(editor, '{"draftField":"fixture-private"}')
    editor.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const inspector = container.querySelector('[aria-label="Configuration file settings"]')!
  expect(inspector.textContent).toContain('Unsaved draft: newer.json')
  expect(inspector.textContent).toContain('draftField')
  expect(inspector.textContent).not.toContain('fixture-private')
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

const registryStatistics = {
  total: 19, providers: 1, deprecated: 0,
  byProvider: { fixture: 19 }, byCategory: { chat: 19 },
  capabilities: { streaming: 12 },
  pricing: { average: 0.001, min: null, max: 0.002, free: 3 },
}

const resolvedModel = {
  id: 'synthetic-model', name: 'Synthetic Model', provider: 'synthetic', aliases: ['fastest'],
  description: 'Synthetic description', category: 'general', capabilities: ['streaming'],
  pricing: { input: '$0.001/1K tokens', output: '$0.002/1K tokens' },
  performance: { speed: 'fast', quality: 'high', accuracy: 'high' },
  contextSize: '128K tokens', maxOutput: '4K tokens', releaseDate: '2025-01-01',
}

async function setModelReference(value: string) {
  const input = container.querySelector<HTMLInputElement>('#model-reference')!
  expect(input).not.toBeNull()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const modelComparison = {
  models: [resolvedModel, { ...resolvedModel, id: 'other-model', name: 'Other model' }],
  summary: {
    capabilities: [{ capability: 'streaming', supportedBy: ['synthetic-model', 'other-model'], count: 2 }],
    performance: [{ type: 'fast', models: ['synthetic-model', 'other-model'] }],
    pricing: { cheapest: 'synthetic-model', mostExpensive: 'other-model' },
    contextSize: { largest: 'synthetic-model', smallest: 'other-model' },
  },
}

async function setRankingField(id: string, value: string) {
  const input = container.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`#${id}`)!
  expect(input).not.toBeNull()
  await act(async () => {
    const prototype = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

for (const mode of ['search', 'best'] as const) {
  const action = mode === 'search' ? 'Search model rankings' : 'Recommend a model'
  const command = mode === 'search' ? 'search_models' : 'recommend_model'
  const payload = mode === 'search'
    ? [{ ...resolvedModel, relevanceScore: 15, matchReasons: ['SDK match reason'] }]
    : { recommended: resolvedModel, score: 174, reasoning: ['SDK explanation'], alternatives: [{ ...resolvedModel, id: 'alternative-model' }] }
  it(`presents ${mode} preferences and complete ranked metadata without Execute`, async () => {
    vi.mocked(invoke).mockImplementation(async (name) => {
      if (name === command) return JSON.stringify(payload)
      if (name === 'discover_models') return JSON.stringify([resolvedModel, { ...resolvedModel, id: 'other-model', provider: 'other-provider' }])
      throw new Error(`Unexpected synthetic IPC: ${name}`)
    })
    await act(async () => { button('Models').click() })
    await setRankingField(`${mode}-use-case`, 'coding')
    if (mode === 'search') {
      for (const [id, value] of [['capability', 'streaming'], ['max-cost', '0.01'], ['min-context', '4096'], ['max-context', '128000'], ['performance', 'fast']]) {
        await setRankingField(`search-${id}`, value)
      }
    } else {
      await act(async () => { button('Load model registry').click() })
      await act(async () => {
        container.querySelector('#best-use-case')!.closest('form')!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((input) => input.click())
        const providers = container.querySelector<HTMLSelectElement>('#best-excluded-providers')!
        for (const option of providers.options) option.selected = true
        providers.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await act(async () => { button(action).click() })
    const table = container.querySelector(`[aria-label="${mode === 'search' ? 'Model search ranking' : 'Model recommendation ranking'}"]`)
    expect(table?.textContent).toContain(mode === 'search' ? 'SDK match reason' : '174')
    expect(container.querySelector(`[aria-label="${mode === 'search' ? 'Search' : 'Recommendation'} model details"]`)?.textContent).toContain('128K tokens')
    expect(container.textContent).toContain('not strict filters')
    expect(vi.mocked(invoke)).toHaveBeenCalledWith(command, expect.objectContaining({
      request: { executable: null, args: [], cwd: null, distro: null },
      preferences: expect.objectContaining({ useCase: 'coding' }),
    }))
    expect(vi.mocked(invoke)).toHaveBeenCalledWith(command, expect.objectContaining({
      preferences: mode === 'search'
        ? { useCase: 'coding', capability: 'streaming', maxCost: 0.01, minContext: 4096, maxContext: 128000, performance: 'fast' }
        : { useCase: 'coding', costEffective: true, highQuality: true, preferLocal: true, vision: true, functionCalling: true, excludeProviders: ['other-provider', resolvedModel.provider] },
    }))
    expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'run_cli')).toBe(false)
    expect(container.querySelector(`#${mode}-fast`)).toBeNull()
    if (mode === 'best') {
      await setRankingField('best-detail-model', '1')
      expect(container.querySelector('[aria-label="Recommendation model details"]')?.textContent).toContain('alternative-model')
    } else {
      await setRankingField('search-max-cost', '0')
      await act(async () => { button(action).click() })
      expect(container.querySelector('[aria-label="Model search ranking"]')).toBeNull()
      expect(vi.mocked(invoke).mock.calls.filter(([name]) => name === command)).toHaveLength(1)
      expect(container.textContent).toContain('positive')
    }

  })
  it(`refuses private and stale ${mode} output and resets preferences for a new context`, async () => {
    let resolveOld!: (value: string) => void
    let calls = 0
    vi.mocked(invoke).mockImplementation(async (name) => {
      if (name === 'discover_cli') return 'Commands:\n  generate  Generate'
      if (name === command) return ++calls === 1 ? new Promise<string>((resolve) => { resolveOld = resolve }) : 'fixture-private'
      throw new Error(`Unexpected synthetic IPC: ${name}`)
    })
    await act(async () => { button('Models').click() })
    await setRankingField(`${mode}-use-case`, 'coding')
    await act(async () => { button(action).click() })
    expect(button(action).disabled).toBe(true)
    await setRankingField('cwd', 'fixture-ranking-context')
    expect(container.querySelector<HTMLSelectElement>(`#${mode}-use-case`)?.value).toBe('')
    await act(async () => { button(action).click() })
    await act(async () => { resolveOld(JSON.stringify(payload)) })
    expect(container.querySelector(`[aria-label="${mode === 'search' ? 'Search' : 'Recommendation'} model details"]`)).toBeNull()
    expect(container.textContent).toContain('Unrecognized model')
    expect(container.textContent).not.toContain('fixture-private')
  })
}

it('refuses incomplete native numeric input instead of treating its empty DOM value as no preference', async () => {
  await act(async () => { button('Models').click() })
  const form = container.querySelector<HTMLFormElement>('[aria-label="search model preferences"]')!
  vi.spyOn(form, 'checkValidity').mockReturnValue(false)
  await act(async () => { button('Search model rankings').click() })
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === 'search_models')).toBe(false)
  expect(container.textContent).toContain('valid numeric')
})

it('makes every ranked result reachable by pagination/details and shows the SDK empty state', async () => {
  let empty = false
  vi.mocked(invoke).mockImplementation(async (name) => {
    if (name === 'search_models') return empty ? 'No models found matching your criteria.' : JSON.stringify(
      Array.from({ length: 25 }, (_, index) => ({ ...resolvedModel, id: `ranked-${index}`, relevanceScore: 25 - index, matchReasons: [] })))
    throw new Error(`Unexpected synthetic IPC: ${name}`)
  })
  await act(async () => { button('Models').click() })
  await act(async () => { button('Search model rankings').click() })
  expect(container.querySelector('[aria-label="Model search ranking"] tbody')?.children).toHaveLength(10)
  await act(async () => { button('Next search results').click() })
  expect(container.querySelector('[aria-label="Model search ranking"] tbody')?.textContent).toContain('ranked-10')
  await act(async () => { button('Next search results').click() })
  expect(container.querySelector('[aria-label="Model search ranking"] tbody')?.children).toHaveLength(5)
  expect(button('Next search results').disabled).toBe(true)
  const option = [...container.querySelector<HTMLSelectElement>('#search-detail-model')!.options]
    .find((item) => item.textContent?.includes('ranked-24'))
  expect(option).toBeDefined()
  await setRankingField('search-detail-model', option!.value)
  expect(container.querySelector('[aria-label="Search model details"]')?.textContent).toContain('ranked-24')
  empty = true
  await act(async () => { button('Search model rankings').click() })
  expect(container.querySelector('[aria-label="Search model details"]')).toBeNull()
  expect(container.textContent).toContain('no ranked models')
})

async function addComparisonReference(value: string) {
  const input = container.querySelector<HTMLInputElement>('#comparison-reference')!
  expect(input).not.toBeNull()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => { button('Add model').click() })
}

it('compares selected model references in tables without entering Execute', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'compare_models') return JSON.stringify(modelComparison)
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Models').click() })
  await act(async () => { container.querySelector<HTMLDetailsElement>('.model-comparison')?.setAttribute('open', '') })
  await addComparisonReference('fastest')
  await addComparisonReference('other-model')
  await act(async () => { button('Compare selected models').click() })
  expect(container.querySelector('[aria-label="Comparison price and context"]')?.textContent).toContain('other-model')
  expect(container.querySelector('[aria-label="Comparison capabilities"]')?.textContent).toContain('streaming')
  expect(container.querySelector('[aria-label="Compared model details 2"]')?.textContent).toContain('128K tokens')
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('compare_models', {
    request: { executable: null, args: [], cwd: null, distro: null }, models: ['fastest', 'other-model'],
  })
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'run_cli')).toBe(false)
  await act(async () => { button('Remove reference 2').click() })
  expect(container.querySelector('[aria-label="Comparison price and context"]')).toBeNull()
  await act(async () => { button('Compare selected models').click() })
  expect(container.textContent).toContain('did not return every selected model')
})

it('rejects private malformed or stale comparison results after a context reset', async () => {
  let resolveOld!: (value: string) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (command === 'compare_models') return ++calls === 1 ? new Promise<string>((resolve) => { resolveOld = resolve }) : 'fixture-private'
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Models').click() })
  await addComparisonReference('fastest')
  await act(async () => { button('Compare selected models').click() })
  expect(button('Compare selected models').disabled).toBe(true)
  const directory = container.querySelector<HTMLInputElement>('#cwd')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(directory, 'fixture-directory')
    directory.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelector('[aria-label="Selected comparison references"]')?.children).toHaveLength(0)
  await addComparisonReference('fastest')
  await act(async () => { button('Compare selected models').click() })
  await act(async () => { resolveOld(JSON.stringify(modelComparison)) })
  expect(container.querySelector('[aria-label="Comparison price and context"]')).toBeNull()
  expect(container.textContent).toContain('Unrecognized model comparison')
  expect(container.textContent).not.toContain('fixture-private')
})

it('resolves a model reference into complete metadata without entering Execute', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'resolve_model') return JSON.stringify(resolvedModel)
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Models').click() })
  await act(async () => { container.querySelector('summary')?.click() })
  await setModelReference('fastest')
  await act(async () => { button('Resolve model').click() })
  const details = container.querySelector('[aria-label="Resolved model details"]')
  expect(details?.textContent).toContain('128K tokens')
  expect(details?.textContent).toContain('$0.002/1K tokens')
  expect(details?.textContent).toContain('Synthetic description')
  expect(details?.textContent).toContain('2025-01-01')
  expect(container.querySelector('h1')?.textContent).toBe('Models')
  expect(vi.mocked(invoke)).toHaveBeenCalledWith('resolve_model', {
    request: { executable: null, args: [], cwd: null, distro: null }, model: 'fastest',
  })
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'run_cli')).toBe(false)
  await setModelReference('')
  await act(async () => { button('Resolve model').click() })
  expect(container.querySelector('[aria-label="Resolved model details"]')).toBeNull()
  expect(container.textContent).toContain('Enter a model name or alias.')
})

it('clears resolved details on context changes and rejects private malformed stale output', async () => {
  let resolveOld!: (value: string) => void
  let calls = 0
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'discover_cli') return 'Commands:\n  generate  Generate'
    if (command !== 'resolve_model') throw new Error(`Unexpected synthetic IPC: ${command}`)
    return ++calls === 1 ? new Promise<string>((resolve) => { resolveOld = resolve }) : 'fixture-private'
  })
  await act(async () => { button('Models').click() })
  await act(async () => { container.querySelector('summary')?.click() })
  await setModelReference('fastest')
  await act(async () => { button('Resolve model').click() })
  const directory = container.querySelector<HTMLInputElement>('#cwd')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(directory, 'fixture-directory')
    directory.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelector<HTMLInputElement>('#model-reference')?.value).toBe('')
  await setModelReference('fastest')
  await act(async () => { button('Resolve model').click() })
  await act(async () => { resolveOld(JSON.stringify(resolvedModel)) })
  expect(container.querySelector('[aria-label="Resolved model details"]')).toBeNull()
  expect(container.textContent).toContain('Unrecognized model details from NeuroLink')
  expect(container.textContent).not.toContain('fixture-private')
})

it('shows registry statistics in tables without starting the raw process runner', async () => {
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === 'discover_model_statistics') return JSON.stringify(registryStatistics)
    throw new Error(`Unexpected synthetic IPC: ${command}`)
  })
  await act(async () => { button('Models').click() })
  await act(async () => { button('Registry stats').click() })
  expect(container.querySelector('[aria-label="Model registry totals"]')?.textContent).toContain('19')
  expect(container.querySelector('[aria-label="Model registry provider counts"]')?.textContent).toContain('fixture')
  expect(container.querySelector('[aria-label="Model registry pricing"]')?.textContent).toContain('Unavailable')
  expect(container.textContent).toContain('zero listed input rate')
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === 'run_cli')).toBe(false)
})

it('discards old statistics after changing context and reports malformed output safely', async () => {
  let resolveOld!: (value: string) => void
  let requests = 0
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command !== 'discover_model_statistics') throw new Error(`Unexpected synthetic IPC: ${command}`)
    requests += 1
    return requests === 1 ? new Promise<string>((resolve) => { resolveOld = resolve }) : 'fixture-private'
  })
  await act(async () => { button('Models').click() })
  await act(async () => { button('Registry stats').click() })
  const directory = container.querySelector<HTMLInputElement>('#cwd')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(directory, 'fixture-directory')
    directory.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => { button('Registry stats').click() })
  expect(container.textContent).toContain('Unrecognized model statistics from NeuroLink')
  expect(container.textContent).not.toContain('fixture-private')
  await act(async () => { resolveOld(JSON.stringify(registryStatistics)) })
  expect(container.querySelector('[aria-label="Model registry totals"]')).toBeNull()
  expect(container.textContent).toContain('Unrecognized model statistics from NeuroLink')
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
