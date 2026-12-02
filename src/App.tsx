import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import {
  buildCliInvocation,
  parseTopLevelCommands,
  redactPreview,
} from './lib/cli'
import { parseProviderList, type DiscoveredProvider } from './lib/providers'
import { parseModelRegistry, type DiscoveredModel } from './lib/models'
import { accountPoolArguments, accountRemovalArguments, codexImportArguments, parseAccounts, type DiscoveredAccount } from './lib/accounts'
import { cancelWhenReady, createProcessGate, processOutcome, runCli, sendProcessInput } from './lib/process'
import { clearActivityLogs, processLogMessage, safeLogExport } from './lib/logs'
import {
  loadInventory,
  loadLogs,
  makeId,
  removeRecord,
  saveInventory,
  saveLogs,
  upsertRecord,
} from './lib/domain'
import type {
  AccountRecord,
  ActivityLog,
  ConnectionRecord,
  InventoryState,
  KeyReference,
  ModelRecord,
  ProviderRecord,
} from './lib/domain'
import './App.css'

type View =
  | 'install'
  | 'config'
  | 'accounts'
  | 'keys'
  | 'providers'
  | 'connections'
  | 'models'
  | 'logs'
  | 'execute'

type EditorKind = 'account' | 'key' | 'provider' | 'connection' | 'model'

interface EnvironmentStatus {
  runtime: 'windows' | 'linux' | 'wsl'
  node: string | null
  npm: string | null
  neurolink: string | null
  wsl_distributions: string[]
}

interface ConfigDocument {
  path: string
  content: string
}

interface ConfigWriteResult {
  path: string
  backup_path: string | null
}

const navItems: Array<[View, string]> = [
  ['install', 'Installation'],
  ['config', 'Configuration'],
  ['accounts', 'Users & accounts'],
  ['keys', 'Keys'],
  ['providers', 'Providers'],
  ['connections', 'Connections'],
  ['models', 'Models'],
  ['logs', 'Logs'],
  ['execute', 'Execute'],
]

function App() {
  const [activeView, setActiveView] = useState<View>('install')
  const [inventory, setInventory] = useState<InventoryState>(loadInventory)
  const [logs, setLogs] = useState<ActivityLog[]>(loadLogs)
  const [environment, setEnvironment] = useState<EnvironmentStatus | null>(null)
  const [environmentStatus, setEnvironmentStatus] = useState('Checking local environment')
  const [distro, setDistro] = useState('')
  const [cwd, setCwd] = useState('')
  const [command, setCommand] = useState('generate')
  const [argumentText, setArgumentText] = useState('"Hello from NeuroLink GUI"')
  const [commands, setCommands] = useState<string[]>([])
  const [help, setHelp] = useState('')
  const [output, setOutput] = useState('')
  const [status, setStatus] = useState('Ready')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [processRunning, setProcessRunning] = useState(false)
  const [cancelPending, setCancelPending] = useState(false)
  const [stdinText, setStdinText] = useState('')
  const unlistenRef = useRef<Array<() => void>>([])
  const activeInvocation = useRef(0)
  const processGate = useRef(createProcessGate())
  const cancelRequest = useRef<AbortController | null>(null)

  const [configFiles, setConfigFiles] = useState<string[]>([])
  const [configPath, setConfigPath] = useState('')
  const [configContent, setConfigContent] = useState('')
  const [loadedConfig, setLoadedConfig] = useState<{ path: string; distro: string; content: string } | null>(null)
  const [configStatus, setConfigStatus] = useState('No configuration loaded')
  const configSelection = useRef(0)
  const [configSaving, setConfigSaving] = useState(false)
  const configSaveInProgress = useRef(false)

  const [query, setQuery] = useState('')
  const [discoveredProviders, setDiscoveredProviders] = useState<DiscoveredProvider[] | null>(null)
  const [providerStatus, setProviderStatus] = useState('Discover providers for the selected runtime.')
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModel[] | null>(null)
  const [modelStatus, setModelStatus] = useState('Load models for the selected runtime.')
  const [discoveredAccounts, setDiscoveredAccounts] = useState<DiscoveredAccount[] | null>(null)
  const [accountStatus, setAccountStatus] = useState('Sync accounts for the selected runtime.')
  const [accountActionPending, setAccountActionPending] = useState(false)
  const [codexLabel, setCodexLabel] = useState('')
  const accountActionInProgress = useRef(false)
  const accountRequest = useRef(0)
  const providerContext = useRef(0)
  const [logFilter, setLogFilter] = useState<'all' | ActivityLog['status']>('all')
  const [logExportStatus, setLogExportStatus] = useState('')
  const clearedLogs = useRef<ActivityLog[] | null>(null)
  const [editorKind, setEditorKind] = useState<EditorKind | null>(null)
  const [editorId, setEditorId] = useState<string | null>(null)
  const [editor, setEditor] = useState<Record<string, string>>({})
  const editorDialog = useRef<HTMLElement | null>(null)
  const editorTrigger = useRef<HTMLElement | null>(null)

  useEffect(() => saveInventory(inventory), [inventory])
  useEffect(() => {
    const justCleared = clearedLogs.current === logs
    clearedLogs.current = null
    if (!justCleared) saveLogs(logs)
  }, [logs])

  const hasUnsavedConfig = loadedConfig ? configContent !== loadedConfig.content : configContent !== ''

  useEffect(() => {
    if (!hasUnsavedConfig) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedConfig])

  useEffect(() => {
    if (!editorKind) return
    editorDialog.current?.querySelector<HTMLElement>('input, select, button')?.focus()
    return () => { editorTrigger.current?.focus() }
  }, [editorKind])

  const updateContext = (nextDistro: string, nextCwd: string) => {
    if (accountActionInProgress.current || configSaveInProgress.current) return
    if (hasUnsavedConfig &&
        !window.confirm('Changing the runtime or working directory will discard unsaved configuration edits. Continue?')) return
    providerContext.current += 1
    accountRequest.current += 1
    configSelection.current += 1
    setDistro(nextDistro)
    setCwd(nextCwd)
    setDiscoveredProviders(null)
    setProviderStatus('Discover providers for the selected runtime.')
    setDiscoveredModels(null)
    setModelStatus('Load models for the selected runtime.')
    setDiscoveredAccounts(null)
    setAccountStatus('Sync accounts for the selected runtime.')
    setConfigFiles([])
    setConfigPath('')
    setConfigContent('')
    setLoadedConfig(null)
    setConfigStatus('No configuration loaded')
  }

  const discoverProviders = async () => {
    const context = providerContext.current
    setProviderStatus('Discovering providers…')
    try {
      const output = await invoke<string>('discover_providers', {
        request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
      })
      const providers = parseProviderList(output)
      if (providerContext.current !== context) return
      setDiscoveredProviders(providers)
      setProviderStatus(providers.length ? `${providers.length} providers discovered.` : 'No providers returned.')
    } catch (error) {
      if (providerContext.current !== context) return
      setDiscoveredProviders(null)
      setProviderStatus(`Provider discovery failed: ${redactPreview(String(error))}`)
    }
  }

  const discoverModels = async () => {
    const context = providerContext.current
    setModelStatus('Loading models…')
    try {
      const output = await invoke<string>('discover_models', {
        request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
      })
      const models = parseModelRegistry(output)
      if (providerContext.current !== context) return
      setDiscoveredModels(models)
      setModelStatus(models.length ? `${models.length} models discovered.` : 'No models returned.')
    } catch (error) {
      if (providerContext.current !== context) return
      setDiscoveredModels(null)
      setModelStatus(`Model discovery failed: ${redactPreview(String(error))}`)
    }
  }

  const discoverAccounts = async (afterSuccess = '') => {
    const context = providerContext.current
    const requestId = ++accountRequest.current
    setAccountStatus('Loading accounts…')
    try {
      const output = await invoke<string>('discover_accounts', {
        request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
      })
      const accounts = parseAccounts(output)
      if (providerContext.current !== context || accountRequest.current !== requestId) return
      setDiscoveredAccounts(accounts)
      setAccountStatus(`${afterSuccess}${accounts.length ? `${accounts.length} accounts discovered.` : 'No authenticated accounts found.'}`)
    } catch (error) {
      if (providerContext.current !== context || accountRequest.current !== requestId) return
      setDiscoveredAccounts(null)
      setAccountStatus(`Account discovery failed: ${redactPreview(String(error))}`)
    }
  }

  const accountRuntime = distro ? `WSL distribution ${distro}` : environment?.runtime === 'linux' ? 'native Linux' : environment?.runtime === 'windows' ? 'native Windows' : 'the native runtime'
  const accountTarget = `${accountRuntime}${cwd ? ` (working directory: ${cwd})` : ''}`

  const removeAccount = (account: DiscoveredAccount) => {
    if (accountActionInProgress.current) return
    let args: string[]
    try {
      args = accountRemovalArguments(account)
    } catch (error) {
      setAccountStatus(String(error))
      return
    }
    if (!window.confirm(`Remove the NeuroLink account "${account.key}" and its stored credentials from ${accountTarget}? This cannot be undone.`)) return
    void runAccountAction(args, 'remove')
  }

  const importCodexAccount = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (accountActionInProgress.current) return
    let args: string[]
    try {
      args = codexImportArguments(codexLabel)
    } catch (error) {
      setAccountStatus(String(error))
      return
    }
    if (!window.confirm(`Import the existing Codex login into NeuroLink on ${accountTarget} as "${codexLabel}"? This stores credentials and may refresh an existing matching account.`)) return
    void runAccountAction(args, 'import')
  }

  const setAccountPool = (account: DiscoveredAccount, action: 'enable' | 'disable') => {
    if (accountActionInProgress.current) return
    let args: string[]
    try {
      args = accountPoolArguments(account, action)
    } catch (error) {
      setAccountStatus(String(error))
      return
    }
    const effect = action === 'disable' ? 'take it out of the proxy pool without deleting credentials' : 'allow it in the proxy pool again'
    if (!window.confirm(`${action === 'disable' ? 'Disable' : 'Enable'} "${account.key}" on ${accountTarget}? This will ${effect}.`)) return
    void runAccountAction(args, action)
  }

  const runAccountAction = async (args: string[], action: 'remove' | 'import' | 'enable' | 'disable') => {
    const labels = {
      remove: { progress: 'Removing account…', success: 'NeuroLink account removed.', failure: 'Account removal failed or its result is unavailable. Refresh the account list before retrying.' },
      import: { progress: 'Importing Codex account…', success: 'Codex account imported.', failure: 'Codex import failed or its result is unavailable. Refresh the account list before retrying.' },
      enable: { progress: 'Enabling account…', success: 'Account enabled for the proxy pool.', failure: 'Account enable failed or its result is unavailable. Refresh the account list before retrying.' },
      disable: { progress: 'Disabling account…', success: 'Account disabled for the proxy pool.', failure: 'Account disable failed or its result is unavailable. Refresh the account list before retrying.' },
    }[action]
    const context = providerContext.current
    const id = crypto.randomUUID()
    accountActionInProgress.current = true
    accountRequest.current += 1
    setAccountActionPending(true)
    setAccountStatus(labels.progress)
    try {
      const result = await runCli(id, { executable: null, args, cwd: cwd || null, distro: distro || null })
      if (processOutcome(result) !== 'finished') {
        throw new Error('Account action failed')
      }
      appendLog('system', 'finished', labels.success)
      if (providerContext.current === context) await discoverAccounts(`${labels.success} `)
    } catch {
      appendLog('system', 'failed', labels.failure)
      if (providerContext.current === context) {
        setAccountStatus(labels.failure)
      }
    } finally {
      accountActionInProgress.current = false
      setAccountActionPending(false)
    }
  }

  useEffect(() => {
    let active = true
    invoke<string>('discover_cli', {
      request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
    })
      .then((text) => {
        if (!active) return
        const discovered = parseTopLevelCommands(text)
        setHelp(text)
        setCommands(discovered)
        setCommand((current) => discovered.includes(current) ? current : discovered[0] || 'generate')
      })
      .catch((error) => {
        if (active) setHelp(redactPreview(String(error)))
      })
    return () => { active = false }
  }, [cwd, distro])

  const refreshEnvironment = async () => {
    setEnvironmentStatus('Checking local environment')
    try {
      const result = await invoke<EnvironmentStatus>('inspect_environment', {
        request: { distro: distro || null },
      })
      setEnvironment(result)
      setEnvironmentStatus('Environment checked')
    } catch (error) {
      setEnvironmentStatus(redactPreview(String(error)))
    }
  }

  useEffect(() => {
    let active = true
    invoke<EnvironmentStatus>('inspect_environment', {
      request: { distro: distro || null },
    })
      .then((result) => {
        if (!active) return
        setEnvironment(result)
        setEnvironmentStatus('Environment checked')
      })
      .catch((error) => {
        if (!active) return
        setEnvironment(null)
        setEnvironmentStatus(redactPreview(String(error)))
      })
    return () => {
      active = false
    }
  }, [distro])

  useEffect(() => () => {
    activeInvocation.current += 1
    cancelRequest.current?.abort()
    unlistenRef.current.forEach((unlisten) => unlisten())
  }, [])

  const appendLog = (
    category: ActivityLog['category'],
    resultStatus: ActivityLog['status'],
    message: string,
    exitCode?: number,
  ) => {
    const runtime: ActivityLog['runtime'] = distro
      ? 'wsl'
      : environment?.runtime === 'linux'
        ? 'linux'
        : 'windows'
    setLogs((current) => [{
      id: makeId('log'),
      timestamp: new Date().toISOString(),
      runtime,
      category,
      status: resultStatus,
      message: redactPreview(message),
      exitCode,
    }, ...current].slice(0, 500))
  }

  const runInvocation = async (
    selectedCommand: string,
    args: string[],
    category: ActivityLog['category'] = 'process',
  ) => {
    if (!processGate.current.tryStart()) return
    const invocation = ++activeInvocation.current
    setProcessRunning(true)
    setActiveView('execute')
    setCommand(selectedCommand)
    setArgumentText(args.join(' '))
    setOutput('')
    setStatus('Running')
    appendLog(category, 'running', processLogMessage('running'))
    unlistenRef.current.forEach((unlisten) => unlisten())
    unlistenRef.current = []
    try {
      const id = crypto.randomUUID()
      const unlistenOutput = await listen<{ stream: 'stdout' | 'stderr'; text: string }>(
        `neurolink-output-${id}`,
        (event) => {
          if (activeInvocation.current === invocation) setOutput((current) => `${current}${event.payload.text}\n`)
        },
      )
      if (activeInvocation.current !== invocation) {
        unlistenOutput()
        return
      }
      unlistenRef.current = [unlistenOutput]
      setSessionId(id)
      const result = await runCli(id, {
        executable: null,
        args: [selectedCommand, ...args],
        cwd: cwd || null,
        distro: distro || null,
      })
      if (activeInvocation.current !== invocation) return
      const { cancelled, exitCode, error } = result
      setStatus(error ? `Process error: ${redactPreview(error)}` : cancelled ? 'Cancelled' : exitCode === null ? 'Process terminated without an exit code' : exitCode === 0 ? 'Finished (exit 0)' : `Failed (exit ${exitCode})`)
      setSessionId(null)
      const outcome = processOutcome(result)
      appendLog(category, outcome, processLogMessage(outcome), exitCode ?? undefined)
    } catch (error) {
      if (activeInvocation.current !== invocation) return
      unlistenRef.current.forEach((unlisten) => unlisten())
      unlistenRef.current = []
      setSessionId(null)
      setStatus('Process failed or result unavailable')
      const message = redactPreview(String(error))
      setOutput(message)
      appendLog(category, 'failed', processLogMessage('failed'))
    } finally {
      processGate.current.finish()
      if (activeInvocation.current === invocation) {
        cancelRequest.current?.abort()
        cancelRequest.current = null
        setCancelPending(false)
        setProcessRunning(false)
      }
    }
  }

  const cancel = async () => {
    if (!sessionId || cancelRequest.current) return
    const request = new AbortController()
    cancelRequest.current = request
    setCancelPending(true)
    setStatus('Cancelling…')
    let accepted = false
    try {
      accepted = await cancelWhenReady(sessionId, request.signal)
    } catch (error) {
      if (!request.signal.aborted) setStatus(`Unable to cancel: ${redactPreview(String(error))}`)
    } finally {
      if (!accepted && cancelRequest.current === request) {
        cancelRequest.current = null
        setCancelPending(false)
      }
    }
  }

  const sendInput = async () => {
    if (!sessionId || !stdinText.trim()) return
    try {
      await sendProcessInput(sessionId, stdinText, setStdinText)
    } catch {
      setStatus('Unable to send process input')
    }
  }

  const runAdvanced = async () => {
    const invocation = buildCliInvocation(command, argumentText, cwd || undefined, distro || undefined)
    await runInvocation(invocation.command, invocation.args)
  }

  const manageNeuroLink = async (action: 'install' | 'update' | 'uninstall') => {
    if (action === 'uninstall' && !window.confirm('Uninstall NeuroLink globally from the selected runtime?')) return
    if (!processGate.current.tryStart()) return
    setProcessRunning(true)
    setStatus(action === 'install' ? 'Installing NeuroLink' : action === 'update' ? 'Updating NeuroLink' : 'Uninstalling NeuroLink')
    setOutput('')
    try {
      const result = await invoke<string>('manage_neurolink', {
        request: { action, distro: distro || null },
      })
      setOutput(result)
      setStatus('Finished')
      appendLog('installation', 'finished', `NeuroLink ${action} completed`)
      await refreshEnvironment()
    } catch (error) {
      const message = redactPreview(String(error))
      setStatus('Failed')
      setOutput(message)
      appendLog('installation', 'failed', `NeuroLink ${action} failed`)
    } finally {
      processGate.current.finish()
      setProcessRunning(false)
    }
  }

  const discoverConfigFiles = async () => {
    const context = providerContext.current
    const selection = configSelection.current
    setConfigStatus('Discovering configuration files')
    try {
      const files = await invoke<string[]>('list_config_files', {
        request: { path: null, content: null, distro: distro || null, cwd: cwd || null },
      })
      if (providerContext.current !== context) return
      setConfigFiles(files)
      setConfigStatus(files.length ? `${files.length} configuration file(s) found` : 'No configuration file found')
      if (files.length && !configPath && configSelection.current === selection) setConfigPath(files[0])
    } catch (error) {
      if (providerContext.current !== context) return
      setConfigStatus(redactPreview(String(error)))
    }
  }

  const updateConfigPath = (path: string) => {
    if (configSaveInProgress.current) return
    if (path === configPath) return
    if (hasUnsavedConfig &&
        !window.confirm('Changing the file will discard unsaved configuration edits. Continue?')) return
    configSelection.current += 1
    setConfigPath(path)
    setConfigContent('')
    setLoadedConfig(null)
    setConfigStatus('Open the selected configuration file.')
  }

  const readConfig = async (path = configPath) => {
    if (!path) return
    if (hasUnsavedConfig &&
        !window.confirm('Opening a file will discard unsaved configuration edits. Continue?')) return
    if (!window.confirm('This file may contain secrets. Opening it will display its raw contents. Continue?')) return
    const context = providerContext.current
    const selection = ++configSelection.current
    const targetDistro = distro
    setConfigStatus('Loading configuration')
    try {
      const document = await invoke<ConfigDocument>('read_config', {
        request: { path, content: null, distro: distro || null },
      })
      if (providerContext.current !== context || configSelection.current !== selection || configSaveInProgress.current) return
      setConfigPath(document.path)
      setConfigContent(document.content)
      setLoadedConfig({ path: document.path, distro: targetDistro, content: document.content })
      setConfigStatus('Configuration loaded')
    } catch (error) {
      if (providerContext.current !== context || configSelection.current !== selection) return
      setConfigStatus(redactPreview(String(error)))
    }
  }

  const writeConfig = async () => {
    if (configSaveInProgress.current) return
    if (!configPath) return
    if (!loadedConfig || loadedConfig.path !== configPath || loadedConfig.distro !== distro) {
      setConfigStatus('Load the selected file in this runtime before saving.')
      return
    }
    if (!window.confirm('The backup may contain secrets and will be stored beside the configuration file. Continue?')) return
    const context = providerContext.current
    const selection = configSelection.current
    configSaveInProgress.current = true
    setConfigSaving(true)
    setConfigStatus('Validating and saving')
    try {
      const result = await invoke<ConfigWriteResult>('write_config', {
        request: { path: configPath, content: configContent, expected_content: loadedConfig.content, distro: distro || null },
      })
      appendLog('configuration', 'finished', 'Configuration saved')
      if (providerContext.current !== context || configSelection.current !== selection) return
      setLoadedConfig({ path: configPath, distro, content: configContent })
      setConfigStatus(result.backup_path ? `Saved; backup: ${result.backup_path}` : 'Saved')
    } catch (error) {
      appendLog('configuration', 'failed', 'Configuration save failed')
      if (providerContext.current !== context || configSelection.current !== selection) return
      const message = redactPreview(String(error))
      setConfigStatus(message)
    } finally {
      configSaveInProgress.current = false
      setConfigSaving(false)
    }
  }

  const openEditor = (kind: EditorKind, id: string | null = null) => {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setEditorKind(kind)
    setEditorId(id)
    if (kind === 'account') {
      const item = inventory.accounts.find((value) => value.id === id)
      setEditor(item ? { name: item.name, provider: item.provider, status: item.status, role: item.role } : { name: '', provider: 'openai', status: 'active', role: 'user' })
    } else if (kind === 'key') {
      const item = inventory.keys.find((value) => value.id === id)
      setEditor(item ? { name: item.name, provider: item.provider, environmentVariable: item.environmentVariable, status: item.status } : { name: '', provider: 'openai', environmentVariable: 'OPENAI_API_KEY', status: 'active' })
    } else if (kind === 'provider') {
      const item = inventory.providers.find((value) => value.id === id)
      setEditor(item ? { name: item.name, status: item.status, baseUrl: item.baseUrl, authReference: item.authReference } : { name: '', status: 'active', baseUrl: '', authReference: '' })
    } else if (kind === 'connection') {
      const item = inventory.connections.find((value) => value.id === id)
      setEditor(item ? { name: item.name, provider: item.provider, endpoint: item.endpoint, status: item.status } : { name: '', provider: 'openai', endpoint: '', status: 'active' })
    } else {
      const item = inventory.models.find((value) => value.id === id)
      setEditor(item ? { name: item.name, provider: item.provider, alias: item.alias, enabled: String(item.enabled) } : { name: '', provider: 'openai', alias: '', enabled: 'true' })
    }
  }

  const saveEditor = () => {
    if (!editorKind) return
    if (!editor.name?.trim()) return
    setInventory((current) => {
      if (editorKind === 'account') {
        const item: AccountRecord = { id: editorId || makeId('account'), name: editor.name, provider: editor.provider || 'openai', status: (editor.status as AccountRecord['status']) || 'unknown', role: editor.role || 'user' }
        const accounts = upsertRecord(current.accounts, item)
        return { ...current, accounts }
      }
      if (editorKind === 'key') {
        const item: KeyReference = { id: editorId || makeId('key'), name: editor.name, provider: editor.provider || 'openai', environmentVariable: editor.environmentVariable || '', status: (editor.status as KeyReference['status']) || 'unknown' }
        const keys = upsertRecord(current.keys, item)
        return { ...current, keys }
      }
      if (editorKind === 'provider') {
        const item: ProviderRecord = { id: editorId || makeId('provider'), name: editor.name, status: (editor.status as ProviderRecord['status']) || 'unknown', baseUrl: editor.baseUrl || '', authReference: editor.authReference || '' }
        const providers = upsertRecord(current.providers, item)
        return { ...current, providers }
      }
      if (editorKind === 'connection') {
        const item: ConnectionRecord = { id: editorId || makeId('connection'), name: editor.name, provider: editor.provider || 'openai', endpoint: editor.endpoint || '', status: (editor.status as ConnectionRecord['status']) || 'unknown' }
        const connections = upsertRecord(current.connections, item)
        return { ...current, connections }
      }
      const item: ModelRecord = { id: editorId || makeId('model'), name: editor.name, provider: editor.provider || 'openai', alias: editor.alias || '', enabled: editor.enabled !== 'false' }
      const models = upsertRecord(current.models, item)
      return { ...current, models }
    })
    appendLog('system', 'finished', `Local ${editorKind} note ${editorId ? 'updated' : 'created'}`)
    setEditorKind(null)
  }

  const deleteRecord = (kind: EditorKind, id: string, label: string) => {
    if (!window.confirm(`Delete local note "${label}"? This does not affect NeuroLink.`)) return
    setInventory((current) => {
      if (kind === 'account') return { ...current, accounts: removeRecord(current.accounts, id) }
      if (kind === 'key') return { ...current, keys: removeRecord(current.keys, id) }
      if (kind === 'provider') return { ...current, providers: removeRecord(current.providers, id) }
      if (kind === 'connection') return { ...current, connections: removeRecord(current.connections, id) }
      return { ...current, models: removeRecord(current.models, id) }
    })
    appendLog('system', 'finished', `Local ${kind} note deleted`)
  }

  const matches = (values: string[]) => values.some((value) => value.toLowerCase().includes(query.toLowerCase()))
  const filteredLogs = logs.filter((item) =>
    (logFilter === 'all' || item.status === logFilter) &&
    (!query || matches([item.message, item.category, item.runtime, item.status]))
  )

  const exportLogs = () => {
    try {
      const blob = new Blob([JSON.stringify(safeLogExport(filteredLogs), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      try {
        const link = document.createElement('a')
        link.href = url
        link.download = `neurolink-logs-${new Date().toISOString().slice(0, 10)}.json`
        link.click()
      } finally {
        URL.revokeObjectURL(url)
      }
      setLogExportStatus('Safe export requested; detailed messages are omitted.')
    } catch {
      setLogExportStatus('Log export failed.')
    }
  }

  const clearLogs = () => {
    try {
      if (!clearActivityLogs(localStorage, (message) => window.confirm(message))) return
      const empty: ActivityLog[] = []
      clearedLogs.current = empty
      setLogs(empty)
      setLogExportStatus('Current and legacy activity logs cleared.')
    } catch {
      setLogExportStatus('Could not clear all activity logs. Some logs may remain; try again.')
    }
  }

  const tableEmpty = 'No records match the current search.'

  return (
    <main className="app-shell">
      <aside>
        <div className="brand"><span className="brand-mark">N</span><div><strong>NeuroLink</strong><small>Desktop</small></div></div>
        <nav className="view-nav" aria-label="NeuroLink management">
          {navItems.map(([view, label]) => (
            <button type="button" key={view} className={activeView === view ? 'active' : ''} onClick={() => setActiveView(view)}>{label}</button>
          ))}
        </nav>
        <label htmlFor="distro">WSL distribution</label>
        <input id="distro" value={distro} onChange={(event) => updateContext(event.target.value, cwd)} placeholder="Windows native (leave empty)" disabled={accountActionPending || configSaving} />
        <label htmlFor="cwd">Working directory</label>
        <input id="cwd" value={cwd} onChange={(event) => updateContext(distro, event.target.value)} placeholder="Optional" disabled={accountActionPending || configSaving} />
        <label htmlFor="command">Advanced command</label>
        <select id="command" value={command} onChange={(event) => setCommand(event.target.value)}>
          {(commands.length ? commands : [command]).map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </aside>

      <section className="workspace">
        <header>
          <div><span className="eyebrow">NeuroLink management</span><h1>{navItems.find(([view]) => view === activeView)?.[1]}</h1></div>
          <span className={`status ${status === 'Running' ? 'running' : ''}`}>{status}</span>
        </header>

        <div className="toolbar">
          {activeView !== 'logs' && activeView !== 'execute' && (
            <input aria-label="Search records" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search..." />
          )}
          {activeView === 'accounts' && (
            <>
              <button type="button" className="secondary" onClick={() => void discoverAccounts()} disabled={accountActionPending}>Sync accounts</button>
              <button type="button" className="secondary" disabled={processRunning} onClick={() => runInvocation('auth', ['status'], 'process')}>Check status</button>
            </>
          )}
          {activeView === 'providers' && (
            <>
              <button type="button" className="secondary" onClick={discoverProviders}>Discover providers</button>
              <button type="button" className="secondary" disabled={processRunning} onClick={() => runInvocation('provider', ['status'], 'process')}>Check connectivity</button>
            </>
          )}
          {activeView === 'models' && (
            <>
              <button type="button" className="secondary" onClick={discoverModels}>Load model registry</button>
              <button type="button" className="secondary" disabled={processRunning} onClick={() => runInvocation('models', ['stats'], 'process')}>Registry stats</button>
            </>
          )}
          {activeView === 'logs' && (
            <>
              <input aria-label="Search logs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search logs..." />
              <select aria-label="Log status" value={logFilter} onChange={(event) => setLogFilter(event.target.value as typeof logFilter)}>
                <option value="all">All statuses</option><option value="running">Running</option><option value="finished">Finished</option><option value="failed">Failed</option><option value="cancelled">Cancelled</option>
              </select>
              <button type="button" className="secondary" onClick={exportLogs}>Export safe logs</button>
              <button type="button" className="danger" onClick={clearLogs}>Clear</button>
            </>
          )}
        </div>

        {activeView === 'install' && (
          <div className="management-view">
            <section className="management-card">
              <div><span className="eyebrow">Runtime</span><h2>{distro ? `WSL — ${distro}` : environment?.runtime === 'linux' ? 'Linux' : 'Windows'}</h2><p>{environmentStatus}</p></div>
              <button type="button" className="secondary" onClick={refreshEnvironment}>Refresh</button>
            </section>
            <div className="status-grid">
              <section><span>Node.js</span><strong>{environment?.node || 'Not found'}</strong></section>
              <section><span>npm</span><strong>{environment?.npm || 'Not found'}</strong></section>
              <section><span>NeuroLink</span><strong>{environment?.neurolink || 'Not installed'}</strong></section>
            </div>
            <section className="management-card actions-card">
              <button type="button" onClick={() => manageNeuroLink('install')} disabled={processRunning || !environment?.npm}>Install</button>
              <button type="button" className="secondary" onClick={() => manageNeuroLink('update')} disabled={processRunning || !environment?.neurolink}>Update</button>
              <button type="button" className="danger" onClick={() => manageNeuroLink('uninstall')} disabled={processRunning || !environment?.neurolink}>Uninstall</button>
            </section>
          </div>
        )}

        {activeView === 'config' && (
          <div className="config-view">
            <div className="config-controls">
              <button type="button" className="secondary" onClick={discoverConfigFiles} disabled={configSaving}>Discover files</button>
              <select aria-label="Discovered configuration file" value={configPath} onChange={(event) => updateConfigPath(event.target.value)} disabled={configSaving}>
                <option value="">Select a configuration file</option>
                {configFiles.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
              <input value={configPath} onChange={(event) => updateConfigPath(event.target.value)} aria-label="Configuration file path" placeholder="Explicit config path" disabled={configSaving} />
              <button type="button" onClick={() => readConfig()} disabled={!configPath || configSaving}>Open</button>
              <button type="button" className="secondary" onClick={writeConfig} disabled={configSaving || !configPath || !loadedConfig || loadedConfig.path !== configPath || loadedConfig.distro !== distro || !!distro || environment?.runtime !== 'linux'}>Save with backup</button>
            </div>
            <p className="config-status" role="status">{configStatus}</p>
            {distro && <p>Saving WSL configuration is temporarily unavailable to prevent unsafe writes.</p>}
            {!distro && environment?.runtime === 'windows' && <p>Saving Windows configuration is temporarily unavailable until file permissions can be preserved.</p>}
            <textarea className="config-editor" value={configContent} onChange={(event) => {
              configSelection.current += 1
              setConfigContent(event.target.value)
              setConfigStatus('Configuration edited.')
            }} spellCheck={false} aria-label="Configuration file content" disabled={configSaving} />
            <div className="config-actions">
              <label className="file-action">
                Import file
                <input
                  type="file"
                  accept=".json,.yaml,.yml,.txt"
                  disabled={configSaving || !loadedConfig || loadedConfig.path !== configPath}
                  onChange={async (event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    event.target.value = ''
                    if (hasUnsavedConfig && !window.confirm('Importing a file will discard unsaved configuration edits. Continue?')) return
                    if (!window.confirm('The imported file may contain secrets. Its raw contents will be displayed. Continue?')) return
                    const context = providerContext.current
                    const selection = configSelection.current
                    try {
                      const content = await file.text()
                      if (providerContext.current !== context || configSelection.current !== selection || configSaveInProgress.current) return
                      setConfigContent(content)
                      setConfigStatus(`Imported ${file.name}; review before saving to the open file.`)
                    } catch {
                      if (providerContext.current === context && configSelection.current === selection) {
                        setConfigStatus('Unable to read the imported file.')
                      }
                    }
                  }}
                />
              </label>
              {!loadedConfig && <span>Open the destination file before importing.</span>}
              <button type="button" className="secondary" onClick={() => {
                if (!configContent) return
                if (!window.confirm('The exported file may contain secrets in plain text. Continue?')) return
                const extension = configPath.toLowerCase().endsWith('.env') ? 'env' : configPath.toLowerCase().endsWith('.json') ? 'json' : 'yaml'
                const blob = new Blob([configContent], { type: extension === 'json' ? 'application/json' : extension === 'env' ? 'text/plain' : 'application/yaml' })
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = `neurolink-config.${extension}`
                link.click()
                URL.revokeObjectURL(url)
              }} disabled={!configContent}>Export file</button>
              <button type="button" className="secondary" disabled={processRunning} onClick={() => runInvocation('config', ['validate'], 'configuration')}>Validate active CLI configuration</button>
            </div>
            <p>CLI validation checks NeuroLink's active configuration, not the editor contents.</p>
            <p>Configuration reset is unavailable here until safe backup and conflict handling are supported. Advanced commands can still modify files.</p>
          </div>
        )}

        {activeView === 'accounts' && (
          <>
          <section className="inventory-view">
            <h2>Authenticated NeuroLink accounts</h2>
            <p role="status">{accountStatus}</p>
            <p>Token status does not indicate whether an account is enabled in the proxy pool. Pool status is not available in the account list.</p>
            <form className="account-import" onSubmit={importCodexAccount}>
              <label htmlFor="codex-label">Codex account label</label>
              <input id="codex-label" value={codexLabel} onChange={(event) => setCodexLabel(event.target.value)} autoComplete="off" disabled={accountActionPending} />
              <button type="submit" disabled={accountActionPending || !codexLabel}>Import existing Codex login</button>
              <p>Imports the existing Codex login from the selected runtime; it does not start a sign-in.</p>
            </form>
            {discoveredAccounts && discoveredAccounts.length > 0 && !discoveredAccounts.some((item) => matches([item.key, item.provider, item.label, item.status])) && <p>No accounts match the search.</p>}
            {discoveredAccounts && discoveredAccounts.length > 0 && (
              <table>
                <thead><tr><th>Account</th><th>Provider</th><th>Label</th><th>Token status</th><th>Actions</th></tr></thead>
                <tbody>{discoveredAccounts.filter((item) => matches([item.key, item.provider, item.label, item.status])).map((item) => (
                  <tr key={item.key}><td>{item.key}</td><td>{item.provider}</td><td>{item.label || 'Default'}</td><td>{item.status}</td><td className="row-actions">
                    <button type="button" className="secondary" disabled={accountActionPending} onClick={() => setAccountPool(item, 'enable')}>Enable</button>
                    <button type="button" className="secondary" disabled={accountActionPending} onClick={() => setAccountPool(item, 'disable')}>Disable</button>
                    <button type="button" className="danger" disabled={accountActionPending} onClick={() => removeAccount(item)}>Remove</button>
                  </td></tr>
                ))}</tbody>
              </table>
            )}
          </section>
          <InventoryTable
            title="Local account notes (not synchronized)"
            rows={inventory.accounts.filter((item) => matches([item.name, item.provider, item.status, item.role]))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Role', 'Status']}
            render={(item) => [item.name, item.provider, item.role, item.status]}
            onAdd={() => openEditor('account')}
            onEdit={(item) => openEditor('account', item.id)}
            onDelete={(item) => deleteRecord('account', item.id, item.name)}
          />
          </>
        )}

        {activeView === 'keys' && (
          <InventoryTable
            title="Local key notes (not synchronized)"
            rows={inventory.keys.filter((item) => matches([item.name, item.provider, item.environmentVariable, item.status]))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Environment reference', 'Status']}
            render={(item) => [item.name, item.provider, item.environmentVariable, item.status]}
            onAdd={() => openEditor('key')}
            onEdit={(item) => openEditor('key', item.id)}
            onDelete={(item) => deleteRecord('key', item.id, item.name)}
          />
        )}

        {activeView === 'providers' && (
          <>
          <section className="inventory-view">
            <h2>Providers listed by NeuroLink setup</h2>
            <p>This list may not include every supported provider. It does not show configured connections.</p>
            <p role="status">{providerStatus}</p>
            {discoveredProviders && discoveredProviders.length > 0 && !discoveredProviders.some((item) => matches([item.id, item.name])) && <p>No providers match the search.</p>}
            {discoveredProviders && discoveredProviders.length > 0 && (
              <table>
                <thead><tr><th>Provider</th><th>Identifier</th></tr></thead>
                <tbody>{discoveredProviders.filter((item) => matches([item.id, item.name])).map((item) => (
                  <tr key={item.id}><td>{item.name}</td><td>{item.id}</td></tr>
                ))}</tbody>
              </table>
            )}
          </section>
          <InventoryTable
            title="Local provider notes (not synchronized)"
            rows={inventory.providers.filter((item) => matches([item.name, item.status, item.baseUrl, item.authReference]))}
            empty={tableEmpty}
            columns={['Name', 'Status', 'Base URL', 'Auth reference']}
            render={(item) => [item.name, item.status, item.baseUrl || 'Default', item.authReference || 'None']}
            onAdd={() => openEditor('provider')}
            onEdit={(item) => openEditor('provider', item.id)}
            onDelete={(item) => deleteRecord('provider', item.id, item.name)}
          />
          </>
        )}

        {activeView === 'connections' && (
          <InventoryTable
            title="Local connection notes (not synchronized)"
            rows={inventory.connections.filter((item) => matches([item.name, item.provider, item.endpoint, item.status]))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Endpoint', 'Status']}
            render={(item) => [item.name, item.provider, item.endpoint || 'Default', item.status]}
            onAdd={() => openEditor('connection')}
            onEdit={(item) => openEditor('connection', item.id)}
            onDelete={(item) => deleteRecord('connection', item.id, item.name)}
          />
        )}

        {activeView === 'models' && (
          <>
          <section className="inventory-view">
            <h2>NeuroLink model registry (read-only)</h2>
            <p role="status">{modelStatus}</p>
            {discoveredModels && discoveredModels.length > 0 && !discoveredModels.some((item) => matches([item.id, item.name, item.provider, ...item.aliases])) && <p>No models match the search.</p>}
            {discoveredModels && discoveredModels.length > 0 && (
              <table>
                <thead><tr><th>Model</th><th>Provider</th><th>Identifier</th><th>Aliases</th></tr></thead>
                <tbody>{discoveredModels.filter((item) => matches([item.id, item.name, item.provider, ...item.aliases])).map((item) => (
                  <tr key={`${item.provider}:${item.id}`}><td>{item.name}</td><td>{item.provider}</td><td>{item.id}</td><td>{item.aliases.join(', ') || 'None'}</td></tr>
                ))}</tbody>
              </table>
            )}
          </section>
          <InventoryTable
            title="Local model notes (not synchronized)"
            rows={inventory.models.filter((item) => matches([item.name, item.provider, item.alias, item.enabled ? 'enabled' : 'disabled']))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Alias', 'Enabled']}
            render={(item) => [item.name, item.provider, item.alias || 'None', item.enabled ? 'Yes' : 'No']}
            onAdd={() => openEditor('model')}
            onEdit={(item) => openEditor('model', item.id)}
            onDelete={(item) => deleteRecord('model', item.id, item.name)}
          />
          </>
        )}

        {activeView === 'logs' && (
          <div className="logs-view">
            <p role="status">{logExportStatus}</p>
            {filteredLogs.length === 0 ? <p className="empty">{tableEmpty}</p> : (
              <table>
                <thead><tr><th>Time</th><th>Runtime</th><th>Category</th><th>Status</th><th>Message</th><th>Exit</th></tr></thead>
                <tbody>{filteredLogs.map((item) => (
                  <tr key={item.id}><td>{new Date(item.timestamp).toLocaleString()}</td><td>{item.runtime}</td><td>{item.category}</td><td><span className={`badge ${item.status}`}>{item.status}</span></td><td className="log-message">{item.message}</td><td>{item.exitCode ?? '—'}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}

        {activeView === 'execute' && (
          <div className="execute-view">
            <div className="composer">
              <label htmlFor="arguments">Arguments and options</label>
              <textarea id="arguments" value={argumentText} onChange={(event) => setArgumentText(event.target.value)} spellCheck={false} />
              <div className="actions">
                <button type="button" onClick={runAdvanced} disabled={processRunning}>Run</button>
                <button type="button" className="danger" onClick={cancel} disabled={!sessionId || cancelPending}>Cancel</button>
              </div>
              <p>Prompts without a line break may not appear. Cancellation may leave subprocesses running, especially on Windows.</p>
              {sessionId && (
                <div className="interactive-input">
                  <label htmlFor="stdin">Interactive response</label>
                  <input id="stdin" type="password" value={stdinText} onChange={(event) => setStdinText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') sendInput() }} />
                  <button type="button" className="secondary" onClick={sendInput}>Send</button>
                </div>
              )}
            </div>
            <div className="panels">
              <section><h2>Output</h2><pre>{output || 'No output yet.'}</pre></section>
              <section><h2>CLI help</h2><pre>{help || 'Command help is loading.'}</pre></section>
            </div>
          </div>
        )}
      </section>

      {editorKind && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorKind(null) }}>
          <section className="dialog" ref={editorDialog} role="dialog" aria-modal="true" aria-label={`${editorId ? 'Edit' : 'Create'} local ${editorKind} note`} onKeyDown={(event) => {
            if (event.key === 'Escape') { setEditorKind(null); return }
            if (event.key !== 'Tab') return
            const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
            if (!focusable.length) return
            if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus() }
            else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus() }
          }}>
            <h2>{editorId ? 'Edit' : 'Create'} local {editorKind} note</h2>
            <p className="secret-note">Local notes are stored unencrypted on this device. Never enter secret values; use references instead.</p>
            {Object.entries(editor).map(([name, value]) => (
              <label key={name}>
                <span>{name.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</span>
                {name === 'status' || name === 'enabled' ? (
                  <select value={value} onChange={(event) => setEditor((current) => ({ ...current, [name]: event.target.value }))}>
                    {name === 'enabled'
                      ? <><option value="true">Enabled</option><option value="false">Disabled</option></>
                      : <><option value="active">Active</option><option value="inactive">Inactive</option><option value="unknown">Unknown</option></>}
                  </select>
                ) : (
                  <input value={value} onChange={(event) => setEditor((current) => ({ ...current, [name]: event.target.value }))} />
                )}
              </label>
            ))}
            <div className="dialog-actions">
              <button type="button" className="secondary" onClick={() => setEditorKind(null)}>Cancel</button>
              <button type="button" onClick={saveEditor} disabled={!editor.name?.trim()}>Save</button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

interface InventoryTableProps<T extends { id: string }> {
  title: string
  rows: T[]
  empty: string
  columns: string[]
  render: (item: T) => string[]
  onAdd: () => void
  onEdit: (item: T) => void
  onDelete: (item: T) => void
}

function InventoryTable<T extends { id: string }>({ title, rows, empty, columns, render, onAdd, onEdit, onDelete }: InventoryTableProps<T>) {
  return (
    <div className="inventory-view">
      <div className="inventory-heading"><h2>{title}</h2><button type="button" onClick={onAdd}>Create note</button></div>
      {rows.length === 0 ? <p className="empty">{empty}</p> : (
        <table>
          <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}<th>Actions</th></tr></thead>
          <tbody>{rows.map((item) => (
            <tr key={item.id}>
              {render(item).map((value, index) => <td key={columns[index]}>{value}</td>)}
              <td className="row-actions"><button type="button" className="secondary" onClick={() => onEdit(item)}>Edit note</button><button type="button" className="danger" onClick={() => onDelete(item)}>Delete note</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  )
}

export default App
