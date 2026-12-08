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
import { parseModelStatistics, type ModelStatistics } from './lib/model-statistics'
import ModelStatisticsView from './ModelStatisticsView'
import ModelResolutionView from './ModelResolutionView'
import ModelComparisonView from './ModelComparisonView'
import ModelRankingView from './ModelRankingView'
import GenerationView from './GenerationView'
import { buildGenerationArgs, createGenerationOutput, GenerationOutputError, parseGenerationResult, type GenerationDraft, type GenerationOutcome, type GenerationResult } from './lib/generation'
import AccountStoreView from './AccountStoreView'
import { cancelWhenReady, createCliRequest, createProcessGate, processOutcome, runCli, sendProcessInput, type ProcessResult } from './lib/process'
import { clearActivityLogs, processLogMessage, safeLogExport } from './lib/logs'
import { parseOpenAIEnv, validateOpenAIConfig } from './lib/openai-config'
import { configFileFormat } from './lib/config-inspection'
import ConfigurationInspector from './ConfigurationInspector'
import InstallationDiscoveryView from './InstallationDiscoveryView'
import ProviderCatalogView from './ProviderCatalogView'
import { installationTarget, parseExecutionInstallation, type ExecutionContext, type InspectedInstallation } from './lib/installation'
import {
  loadLogs,
  makeId,
  saveLogs,
} from './lib/domain'
import type { ActivityLog } from './lib/domain'
import './App.css'

type View =
  | 'install'
  | 'config'
  | 'accounts'
  | 'providers'
  | 'models'
  | 'generate'
  | 'logs'
  | 'execute'

interface EnvironmentStatus {
  runtime: 'windows' | 'linux' | 'wsl'
  node: string | null
  npm: string | null
  neurolink: string | null
  wsl_distributions: string[]
  issues?: Partial<Record<'node' | 'npm' | 'neurolink' | 'wsl', string>>
}

interface InvocationOptions {
  view: 'execute' | 'generate'
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void
  onSuccess?: () => void
}

interface ConfigDocument {
  path: string
  content: string
}

const navItems: Array<[View, string]> = [
  ['install', 'Installation'],
  ['config', 'Configuration'],
  ['accounts', 'Users & accounts'],
  ['providers', 'Providers'],
  ['models', 'Models'],
  ['generate', 'Generate'],
  ['logs', 'Logs'],
  ['execute', 'Execute'],
]

function App() {
  const [activeView, setActiveView] = useState<View>('install')
  const [logs, setLogs] = useState<ActivityLog[]>(loadLogs)
  const [environment, setEnvironment] = useState<EnvironmentStatus | null>(null)
  const [installationCandidate, setInstallationCandidate] = useState<InspectedInstallation | null>(null)
  const [execution, setExecution] = useState<ExecutionContext>({ mode: 'detected' })
  const [activating, setActivating] = useState(false)
  const [activationStatus, setActivationStatus] = useState('')
  const activationRequest = useRef(0)
  const helpRequest = useRef(0)
  const [environmentStatus, setEnvironmentStatus] = useState('Checking local environment')
  const environmentRequest = useRef(0)
  const [distro, setDistro] = useState('')
  const candidateRuntime = distro ? 'wsl' : environment?.runtime === 'windows' ? 'windows_native'
    : environment?.runtime === 'linux' ? 'linux_native' : null
  const providerCandidate = installationCandidate?.runtime.kind === candidateRuntime &&
    (installationCandidate.runtime.kind !== 'wsl' || installationCandidate.runtime.distribution === distro)
    ? installationCandidate : null
  const [cwd, setCwd] = useState('')
  const [command, setCommand] = useState('generate')
  const [argumentText, setArgumentText] = useState('"Hello from NeuroLink GUI"')
  const [commands, setCommands] = useState<string[]>([])
  const [help, setHelp] = useState('')
  const [output, setOutput] = useState('')
  const [status, setStatus] = useState('Ready')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [processRunning, setProcessRunning] = useState(false)
  const [processSurface, setProcessSurface] = useState<View | null>(null)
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
  const [inspectionSource, setInspectionSource] = useState<{ path: string; content: string; origin: 'file' | 'imported' } | null>(null)
  const [configStatus, setConfigStatus] = useState('No configuration loaded')
  const [configRawVisible, setConfigRawVisible] = useState(false)
  const [configRevision, setConfigRevision] = useState(0)
  const configSelection = useRef(0)
  const [openaiDirectory, setOpenaiDirectory] = useState('')
  const [openaiKey, setOpenaiKey] = useState('')
  const [openaiModel, setOpenaiModel] = useState('')
  const [openaiStatus, setOpenaiStatus] = useState('')
  const [openaiCreating, setOpenaiCreating] = useState(false)
  const openaiCreateInProgress = useRef(false)
  const openaiImportRequest = useRef(0)

  const [query, setQuery] = useState('')
  const [discoveredProviders, setDiscoveredProviders] = useState<DiscoveredProvider[] | null>(null)
  const [providerStatus, setProviderStatus] = useState('Discover providers for the selected runtime.')
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModel[] | null>(null)
  const [modelStatus, setModelStatus] = useState('Load models for the selected runtime.')
  const [modelStatistics, setModelStatistics] = useState<ModelStatistics | null>(null)
  const [statisticsStatus, setStatisticsStatus] = useState('')
  const [statisticsLoading, setStatisticsLoading] = useState(false)
  const statisticsRequest = useRef(0)
  const providerRequest = useRef(0)
  const modelRequest = useRef(0)
  const providerContext = useRef(0)
  const [logFilter, setLogFilter] = useState<'all' | ActivityLog['status']>('all')
  const [logExportStatus, setLogExportStatus] = useState('')
  const clearedLogs = useRef<ActivityLog[] | null>(null)
  useEffect(() => {
    const justCleared = clearedLogs.current === logs
    clearedLogs.current = null
    if (!justCleared) saveLogs(logs)
  }, [logs])

  const hasUnsavedConfig = loadedConfig ? configContent !== loadedConfig.content : configContent !== ''
  const cliUnavailable = execution.mode === 'selected' && execution.installation === null
  const cliBusy = processRunning || activating || cliUnavailable
  const cliVersion = execution.mode === 'selected' ? execution.installation?.version : environment?.neurolink
  const advancedUnavailable = execution.mode === 'selected' && !commands.includes(command)

  const resetCliResults = () => {
    providerContext.current += 1
    providerRequest.current += 1
    modelRequest.current += 1
    statisticsRequest.current += 1
    helpRequest.current += 1
    setDiscoveredProviders(null)
    setProviderStatus('Discover providers for the selected runtime.')
    setDiscoveredModels(null)
    setModelStatus('Load models for the selected runtime.')
    setModelStatistics(null)
    setStatisticsStatus('')
    setStatisticsLoading(false)
    setHelp('')
    setCommands([])
    activeInvocation.current += 1
    setOutput('')
    setStatus('Ready')
    setStdinText('')
  }

  const changeCandidate = (candidate: InspectedInstallation | null) => {
    setInstallationCandidate(candidate)
    activationRequest.current += 1
    setActivating(false)
    setActivationStatus('')
    if (execution.mode === 'selected') {
      setExecution({ mode: 'selected', installation: null })
      resetCliResults()
    }
  }

  const activateCandidate = async () => {
    if (!providerCandidate || processRunning || openaiCreating || activating) return
    const candidate = installationTarget(providerCandidate)
    const revision = ++activationRequest.current
    resetCliResults()
    setExecution({ mode: 'selected', installation: null })
    setActivating(true)
    setActivationStatus('Verifying the execution target')
    try {
      const response = await invoke<unknown>('verify_execution_installation', { request: candidate })
      if (revision !== activationRequest.current) return
      setExecution({ mode: 'selected', installation: parseExecutionInstallation(response, candidate) })
      setActivationStatus('Selected installation activated for CLI actions. Each action revalidates this target.')
      appendLog('installation', 'finished', 'Selected installation activated for CLI actions.')
    } catch {
      if (revision !== activationRequest.current) return
      setActivationStatus('Installation activation failed. Inspect the installation and retry.')
      appendLog('installation', 'failed', 'Installation activation failed.')
    } finally {
      if (revision === activationRequest.current) setActivating(false)
    }
  }

  const useDetectedCli = () => {
    if (processRunning || openaiCreating) return
    activationRequest.current += 1
    setActivating(false)
    resetCliResults()
    setExecution({ mode: 'detected' })
    setActivationStatus('Detected CLI selected explicitly.')
  }

  useEffect(() => {
    if (!hasUnsavedConfig) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedConfig])

  const updateContext = (nextDistro: string, nextCwd: string) => {
    if (processRunning || openaiCreateInProgress.current) return
    if (hasUnsavedConfig &&
        !window.confirm('Changing the runtime or working directory will discard unsaved configuration edits. Continue?')) return
    if (nextDistro !== distro) {
      changeCandidate(null)
      environmentRequest.current += 1
      setEnvironment(null)
      setEnvironmentStatus('Checking local environment')
    }
    activationRequest.current += 1
    setActivating(false)
    resetCliResults()
    openaiImportRequest.current += 1
    setOpenaiKey('')
    setOpenaiStatus('')
    configSelection.current += 1
    setDistro(nextDistro)
    setCwd(nextCwd)
    setConfigFiles([])
    setConfigPath('')
    setConfigContent('')
    setLoadedConfig(null)
    setInspectionSource(null)
    setConfigRawVisible(false)
    setConfigStatus('No configuration loaded')
  }

  const discoverProviders = async () => {
    const context = providerContext.current
    const requestId = ++providerRequest.current
    setProviderStatus('Discovering providers…')
    try {
      const output = await invoke<string>('discover_providers', {
        request: createCliRequest([], cwd, distro, execution),
      })
      const providers = parseProviderList(output)
      if (providerContext.current !== context || providerRequest.current !== requestId) return
      setDiscoveredProviders(providers)
      setProviderStatus(providers.length ? `${providers.length} providers discovered.` : 'No providers returned.')
    } catch (error) {
      if (providerContext.current !== context || providerRequest.current !== requestId) return
      setDiscoveredProviders(null)
      setProviderStatus(`Provider discovery failed: ${redactPreview(String(error))}`)
    }
  }

  const discoverModels = async () => {
    const context = providerContext.current
    const requestId = ++modelRequest.current
    setModelStatus('Loading models…')
    try {
      const output = await invoke<string>('discover_models', {
        request: createCliRequest([], cwd, distro, execution),
      })
      const models = parseModelRegistry(output)
      if (providerContext.current !== context || modelRequest.current !== requestId) return
      setDiscoveredModels(models)
      setModelStatus(models.length ? `${models.length} models discovered.` : 'No models returned.')
    } catch (error) {
      if (providerContext.current !== context || modelRequest.current !== requestId) return
      setDiscoveredModels(null)
      setModelStatus(`Model discovery failed: ${redactPreview(String(error))}`)
    }
  }

  const discoverModelStatistics = async () => {
    const context = providerContext.current
    const requestId = ++statisticsRequest.current
    setModelStatistics(null)
    setStatisticsLoading(true)
    setStatisticsStatus('Loading model registry statistics')
    try {
      const output = await invoke<string>('discover_model_statistics', {
        request: createCliRequest([], cwd, distro, execution),
      })
      const statistics = parseModelStatistics(output)
      if (context !== providerContext.current || requestId !== statisticsRequest.current) return
      setModelStatistics(statistics)
      setStatisticsStatus('Model registry statistics loaded.')
    } catch (error) {
      if (context !== providerContext.current || requestId !== statisticsRequest.current) return
      setStatisticsStatus(`Model statistics failed: ${redactPreview(String(error))}`)
    } finally {
      if (context === providerContext.current && requestId === statisticsRequest.current) setStatisticsLoading(false)
    }
  }

  const accountRuntime = distro ? `WSL distribution ${distro}` : environment?.runtime === 'linux' ? 'native Linux' : environment?.runtime === 'windows' ? 'native Windows' : 'the native runtime'
  const accountTarget = execution.mode === 'selected'
    ? execution.installation
      ? `${accountRuntime}: ${execution.installation.package} (${execution.installation.version})${cwd ? ` (working directory: ${cwd})` : ''}`
      : 'no active selected installation; inspect and activate a target'
    : `${accountRuntime}${cwd ? ` (working directory: ${cwd})` : ''} (detected CLI)`

  useEffect(() => {
    let active = true
    if (execution.mode === 'selected') return () => { active = false }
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
  }, [cwd, distro, execution.mode])

  const discoverCommandHelp = async () => {
    const revision = ++helpRequest.current
    const context = providerContext.current
    try {
      const text = await invoke<string>('discover_cli', { request: createCliRequest([], cwd, distro, execution) })
      if (revision !== helpRequest.current || context !== providerContext.current) return
      const discovered = parseTopLevelCommands(text)
      setHelp(text)
      setCommands(discovered)
      setCommand((current) => discovered.includes(current) ? current : discovered[0] || 'generate')
    } catch (error) {
      if (revision === helpRequest.current && context === providerContext.current) setHelp(redactPreview(String(error)))
    }
  }

  const refreshEnvironment = async () => {
    const requestId = ++environmentRequest.current
    setEnvironmentStatus('Checking local environment')
    try {
      const result = await invoke<EnvironmentStatus>('inspect_environment', {
        request: { distro: distro || null },
      })
      if (environmentRequest.current !== requestId) return
      setEnvironment(result)
      setEnvironmentStatus(Object.keys(result.issues ?? {}).length ? 'Environment inspection incomplete' : 'Environment checked')
    } catch (error) {
      if (environmentRequest.current !== requestId) return
      setEnvironment(null)
      setEnvironmentStatus(redactPreview(String(error)))
    }
  }

  useEffect(() => {
    let active = true
    const requestId = ++environmentRequest.current
    invoke<EnvironmentStatus>('inspect_environment', {
      request: { distro: distro || null },
    })
      .then((result) => {
        if (!active || environmentRequest.current !== requestId) return
        setEnvironment(result)
        setEnvironmentStatus(Object.keys(result.issues ?? {}).length ? 'Environment inspection incomplete' : 'Environment checked')
      })
      .catch((error) => {
        if (!active || environmentRequest.current !== requestId) return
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
    options?: InvocationOptions,
  ): Promise<ProcessResult | null> => {
    if (!processGate.current.tryStart()) {
      setStatus('A process is already running')
      return null
    }
    const invocation = ++activeInvocation.current
    setProcessRunning(true)
    setProcessSurface(options?.view ?? 'execute')
    setActiveView(options?.view ?? 'execute')
    if (options?.view !== 'generate') {
      setCommand(selectedCommand)
      setArgumentText(args.join(' '))
      setOutput('')
    }
    setStatus('Running')
    appendLog(category, 'running', processLogMessage('running'))
    unlistenRef.current.forEach((unlisten) => unlisten())
    unlistenRef.current = []
    try {
      const id = crypto.randomUUID()
      const unlistenOutput = await listen<{ stream: 'stdout' | 'stderr'; text: string }>(
        `neurolink-output-${id}`,
        (event) => {
          if (activeInvocation.current !== invocation) return
          if (options?.onOutput) options.onOutput(event.payload.stream, event.payload.text)
          else setOutput((current) => `${current}${event.payload.text}\n`)
        },
      )
      if (activeInvocation.current !== invocation) {
        unlistenOutput()
        return null
      }
      unlistenRef.current = [unlistenOutput]
      setSessionId(id)
      const result = await runCli(id, createCliRequest([selectedCommand, ...args], cwd, distro, execution))
      if (activeInvocation.current !== invocation) return null
      const { cancelled, exitCode, error } = result
      const outcome = processOutcome(result)
      if (outcome === 'finished') options?.onSuccess?.()
      setStatus(options?.view === 'generate'
        ? outcome === 'finished' ? 'Generation completed' : outcome === 'cancelled' ? 'Generation cancelled' : 'Generation failed or result unavailable.'
        : error ? `Process error: ${redactPreview(error)}` : cancelled ? 'Cancelled' : exitCode === null ? 'Process terminated without an exit code' : exitCode === 0 ? 'Finished (exit 0)' : `Failed (exit ${exitCode})`)
      setSessionId(null)
      appendLog(category, outcome, processLogMessage(outcome), exitCode ?? undefined)
      return result
    } catch (error) {
      if (activeInvocation.current !== invocation) return null
      unlistenRef.current.forEach((unlisten) => unlisten())
      unlistenRef.current = []
      setSessionId(null)
      setStatus(options?.view === 'generate' ? 'Generation failed or result unavailable.' : 'Process failed or result unavailable')
      const message = redactPreview(String(error))
      if (options?.view !== 'generate') setOutput(message)
      appendLog(category, 'failed', processLogMessage('failed'))
      return null
    } finally {
      processGate.current.finish()
      if (activeInvocation.current === invocation) {
        unlistenRef.current.forEach((unlisten) => unlisten())
        unlistenRef.current = []
        cancelRequest.current?.abort()
        cancelRequest.current = null
        setCancelPending(false)
        setProcessRunning(false)
        setProcessSurface(null)
      }
    }
  }

  const generateContent = async (draft: GenerationDraft): Promise<GenerationOutcome> => {
    const output = createGenerationOutput()
    let generated: GenerationResult | null = null
    let reason: 'process' | 'invalid-output' | 'output-limit' = 'process'
    const result = await runInvocation('generate', buildGenerationArgs(draft, discoveredModels ?? []), 'process', {
      view: 'generate',
      onOutput: (stream, text) => output.append(stream, text),
      onSuccess: () => {
        try {
          generated = parseGenerationResult(output.finish())
        } catch (error) {
          if (error instanceof GenerationOutputError) reason = error.reason
          throw error
        }
      },
    })
    if (result && processOutcome(result) === 'cancelled') return { status: 'cancelled' }
    return generated ? { status: 'finished', result: generated } : { status: 'failed', reason }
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
    if (advancedUnavailable) {
      setStatus('Discover commands for this installation before using the advanced runner.')
      return
    }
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
    if (path === configPath) return
    if (hasUnsavedConfig &&
        !window.confirm('Changing the file will discard unsaved configuration edits. Continue?')) return
    configSelection.current += 1
    setConfigPath(path)
    setConfigContent('')
    setLoadedConfig(null)
    setInspectionSource(null)
    setConfigRawVisible(false)
    setConfigStatus('Open the selected configuration file.')
  }

  const readConfig = async (path = configPath) => {
    if (!path) return
    if (hasUnsavedConfig &&
        !window.confirm('Opening a file will discard unsaved configuration edits. Continue?')) return
    setConfigRawVisible(false)
    const context = providerContext.current
    const selection = ++configSelection.current
    setConfigRevision((revision) => revision + 1)
    const targetDistro = distro
    setConfigStatus('Loading configuration')
    try {
      const document = await invoke<ConfigDocument>('read_config', {
        request: { path, content: null, distro: distro || null },
      })
      if (providerContext.current !== context || configSelection.current !== selection) return
      setConfigPath(document.path)
      setConfigContent(document.content)
      setLoadedConfig({ path: document.path, distro: targetDistro, content: document.content })
      setInspectionSource({ path: document.path, content: document.content, origin: 'file' })
      setConfigStatus('Configuration loaded')
    } catch (error) {
      if (providerContext.current !== context || configSelection.current !== selection) return
      setConfigStatus(redactPreview(String(error)))
    }
  }

  const createOpenAIConfig = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (openaiCreateInProgress.current) return
    if (distro || environment?.runtime !== 'windows') {
      setOpenaiStatus('Creation is available only on native Windows.')
      return
    }
    if (!openaiDirectory.trim()) {
      setOpenaiStatus('Choose an existing target directory.')
      return
    }
    const validation = validateOpenAIConfig(openaiKey, openaiModel)
    if (validation) {
      setOpenaiStatus(validation)
      return
    }
    openaiCreateInProgress.current = true
    openaiImportRequest.current += 1
    setOpenaiCreating(true)
    setOpenaiStatus('Creating new configuration…')
    try {
      await invoke('create_openai_env', {
        request: { directory: openaiDirectory, api_key: openaiKey, model: openaiModel, distro: distro || null },
      })
      setOpenaiKey('')
      setOpenaiStatus('Created .env. The environment and dotenv settings may override or disable it; no connection was tested.')
    } catch (error) {
      const message = redactPreview(String(error)).replaceAll(openaiKey, '[REDACTED]')
      setOpenaiStatus(`Creation failed: ${message}`)
    } finally {
      openaiCreateInProgress.current = false
      setOpenaiCreating(false)
    }
  }

  const matches = (values: string[]) => values.some((value) => value.toLowerCase().includes(query.toLowerCase()))
  const environmentVersion = (program: 'node' | 'npm' | 'neurolink') => {
    if (!environment || environment.issues?.[program]) return 'Unknown'
    return environment[program] || (program === 'neurolink' ? 'Not installed' : 'Not found')
  }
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
        <details className="execution-context">
          <summary>{execution.mode === 'detected' ? 'CLI: detected installation'
            : execution.installation ? `CLI: selected ${execution.installation.version}` : 'CLI: selected target unavailable'}</summary>
          <p>{execution.mode === 'detected' ? 'CLI actions use the detected installation until you explicitly select a target.'
            : execution.installation ? `${execution.installation.node}\n${execution.installation.package}\n${execution.installation.entry}`
              : 'Inspect and activate an installation, or explicitly choose Use detected CLI. No automatic fallback is used.'}</p>
        </details>
        <nav className="view-nav" aria-label="NeuroLink management">
          {navItems.map(([view, label]) => (
            <button type="button" key={view} className={activeView === view ? 'active' : ''} onClick={() => setActiveView(view)}>{label}</button>
          ))}
        </nav>
        <label htmlFor="distro">WSL distribution</label>
        <input id="distro" value={distro} onChange={(event) => updateContext(event.target.value, cwd)} placeholder="Windows native (leave empty)" disabled={processRunning || openaiCreating} />
        <label htmlFor="cwd">Working directory</label>
        <input id="cwd" value={cwd} onChange={(event) => updateContext(distro, event.target.value)} placeholder="Optional" disabled={processRunning || openaiCreating} />
        {activeView === 'execute' && (
          <>
            <label htmlFor="command">Advanced command</label>
            <select id="command" value={command} onChange={(event) => setCommand(event.target.value)}>
              {(commands.length ? commands : [command]).map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </>
        )}
      </aside>

      <section className="workspace">
        <header>
          <div><h1>{navItems.find(([view]) => view === activeView)?.[1]}</h1></div>
          <span className={`status ${status === 'Running' ? 'running' : ''}`}>{status}</span>
        </header>

        <div className="toolbar">
          {(activeView === 'providers' || activeView === 'models') && (
            <input aria-label="Search records" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search..." />
          )}
          {activeView === 'providers' && (
            <>
              <button type="button" className="secondary" disabled={cliBusy} onClick={discoverProviders}>Discover providers</button>
            </>
          )}
          {activeView === 'models' && (
            <>
              <button type="button" className="secondary" disabled={cliBusy} onClick={discoverModels}>Load model registry</button>
              <button type="button" className="secondary" disabled={cliBusy || statisticsLoading || !cliVersion} onClick={discoverModelStatistics}>Registry stats</button>
            </>
          )}
          {activeView === 'generate' && <button type="button" className="secondary"
            disabled={cliBusy || execution.mode !== 'selected' || cliVersion !== '13.20.6'}
            onClick={() => void discoverModels()}>Load generation models</button>}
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
              <div><h2>{distro ? `WSL — ${distro}` : environment?.runtime === 'linux' ? 'Linux' : environment?.runtime === 'windows' ? 'Windows' : 'Unknown runtime'}</h2><p>{environmentStatus}</p></div>
              <button type="button" className="secondary" onClick={refreshEnvironment}>Refresh</button>
            </section>
            <div className="status-grid">
              <section><span>Node.js</span><strong>{environmentVersion('node')}</strong></section>
              <section><span>npm</span><strong>{environmentVersion('npm')}</strong></section>
              <section><span>NeuroLink</span><strong>{environmentVersion('neurolink')}</strong></section>
            </div>
            {Object.entries(environment?.issues ?? {}).map(([program, issue]) => typeof issue === 'string' && (
              <p key={program} role="alert">{program}: {redactPreview(issue)}. Retry with Refresh.</p>
            ))}
            <section className="management-card actions-card">
              <button type="button" onClick={() => manageNeuroLink('install')} disabled={processRunning || execution.mode === 'selected' || !environment?.npm}>Install</button>
              <button type="button" className="secondary" onClick={() => manageNeuroLink('update')} disabled={processRunning || execution.mode === 'selected' || !environment?.neurolink}>Update</button>
              <button type="button" className="danger" onClick={() => manageNeuroLink('uninstall')} disabled={processRunning || execution.mode === 'selected' || !environment?.neurolink}>Uninstall</button>
            </section>
            <p>These npm actions manage the detected global installation, not an arbitrary inspected package.</p>
            <InstallationDiscoveryView key={JSON.stringify(distro ? ['wsl', distro] : [environment?.runtime, null])}
              runtime={environment?.runtime ?? null} distro={distro} disabled={processRunning || openaiCreating}
              initialCandidate={providerCandidate} onCandidateChange={changeCandidate} />
            <section className="execution-target" aria-label="CLI execution target">
              <h2>CLI execution target</h2>
              <p>{execution.mode === 'detected' ? 'CLI actions currently use the detected installation.'
                : execution.installation ? `Selected package: ${execution.installation.package} (${execution.installation.version}).`
                  : 'Selected CLI actions are unavailable until an installation is activated. No detected-CLI fallback is used.'}</p>
              <p>Activation verifies the inspected paths without importing the SDK or running its CLI.
                Subsequent CLI actions may read configuration and initialize the SDK. Only the observed 13.20.6 contract is supported here.</p>
              <div className="execution-actions">
                <button type="button" onClick={() => void activateCandidate()}
                  disabled={!providerCandidate || providerCandidate.version !== '13.20.6' || processRunning || openaiCreating || activating}>Use this installation</button>
                <button type="button" className="secondary" onClick={useDetectedCli}
                  disabled={execution.mode === 'detected' || processRunning || openaiCreating}>Use detected CLI</button>
              </div>
              {activationStatus && <p role="status">{activationStatus}</p>}
            </section>
          </div>
        )}

        {activeView === 'config' && (
          <div className="config-view">
            <div className="config-heading"><h2>Inspect configuration</h2><a href="#openai-creation">Create a new OpenAI configuration</a></div>
            <div className="config-controls">
              <button type="button" className="secondary" onClick={discoverConfigFiles}>Discover files</button>
              <select aria-label="Discovered configuration file" value={configPath} onChange={(event) => updateConfigPath(event.target.value)}>
                <option value="">Select a configuration file</option>
                {configFiles.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
              <input value={configPath} onChange={(event) => updateConfigPath(event.target.value)} aria-label="Configuration file path" placeholder="Explicit config path" />
              <button type="button" onClick={() => readConfig()} disabled={!configPath}>Open</button>
              <button type="button" className="secondary" disabled aria-describedby="config-save-limitation">Save with backup</button>
            </div>
            <p className="config-status" role="status">{configStatus}</p>
            <p id="config-save-limitation">Saving Linux configuration is unavailable because concurrent changes can race the final replacement. Editing existing Windows and WSL files is also unavailable until safe writes are supported.</p>
            {inspectionSource && <ConfigurationInspector key={configRevision} path={inspectionSource.path} content={configContent} source={configContent !== inspectionSource.content ? 'draft' : inspectionSource.origin} />}
            <button type="button" className="secondary" disabled={!inspectionSource} onClick={() => {
              if (configRawVisible || window.confirm('Raw configuration may contain credentials and other secrets. Display the advanced raw editor?')) setConfigRawVisible(!configRawVisible)
            }}>{configRawVisible ? 'Hide raw editor' : 'Open raw editor'}</button>
            {configRawVisible && <textarea className="config-editor" value={configContent} onChange={(event) => {
              configSelection.current += 1
              setConfigRevision((revision) => revision + 1)
              setConfigContent(event.target.value)
              setConfigStatus('Configuration edited.')
            }} spellCheck={false} aria-label="Configuration file content" />}
            <div className="config-actions">
              <label className="file-action">
                Import file
                <input
                  type="file"
                  onChange={async (event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    event.target.value = ''
                    if (hasUnsavedConfig && !window.confirm('Importing a file will discard unsaved configuration edits. Continue?')) return
                    const context = providerContext.current
                    const selection = ++configSelection.current
                    try {
                      const content = await file.text()
                      if (providerContext.current !== context || configSelection.current !== selection) return
                      setConfigContent(content)
                      setInspectionSource({ path: file.name, content, origin: 'imported' })
                      setConfigRawVisible(false)
                      setConfigRevision((revision) => revision + 1)
                      setConfigStatus(`Imported ${file.name} for inspection; existing files have not been modified.`)
                    } catch {
                      if (providerContext.current === context && configSelection.current === selection) {
                        setConfigStatus('Unable to read the imported file.')
                      }
                    }
                  }}
                />
              </label>
              <button type="button" className="secondary" onClick={() => {
                if (!inspectionSource) return
                if (!window.confirm('The exported file may contain secrets in plain text. Continue?')) return
                const format = configFileFormat(inspectionSource.path)
                const extension = format === 'dotenv' ? 'env' : format ?? 'txt'
                const blob = new Blob([configContent], { type: extension === 'json' ? 'application/json' : extension === 'yaml' ? 'application/yaml' : 'text/plain' })
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = `neurolink-config.${extension}`
                link.click()
                URL.revokeObjectURL(url)
              }} disabled={!inspectionSource}>Export file</button>
              <button type="button" className="secondary" disabled={processRunning} onClick={() => runInvocation('config', ['validate'], 'configuration')}>Validate active CLI configuration</button>
            </div>
            <p>CLI validation checks NeuroLink's active configuration, not the editor contents.</p>
            <p>Configuration reset is unavailable here until safe backup and conflict handling are supported. Advanced commands can still modify files.</p>
            <form id="openai-creation" className="openai-form" onSubmit={(event) => void createOpenAIConfig(event)}>
              <h2>Create a new OpenAI configuration</h2>
              <p>Creates only a new .env in an existing native Windows directory on a local NTFS drive, without links in its path. An existing file is never replaced. The file contains your API key in plaintext. Linux and WSL creation are unavailable.</p>
              <p>Inherited environment values take precedence. DOTENV_CONFIG_PATH can select another file and NEUROLINK_DOTENV can disable loading. Validation checks syntax, not connectivity.</p>
              <label htmlFor="openai-directory">Target directory</label>
              <input id="openai-directory" aria-label="OpenAI target directory" value={openaiDirectory} onChange={(event) => setOpenaiDirectory(event.target.value)} disabled={openaiCreating} />
              <label htmlFor="openai-key">OpenAI API key</label>
              <input id="openai-key" aria-label="OpenAI API key" type="password" autoComplete="off" value={openaiKey} onChange={(event) => { openaiImportRequest.current += 1; setOpenaiKey(event.target.value) }} disabled={openaiCreating} />
              <label htmlFor="openai-model">Model (optional)</label>
              <input id="openai-model" aria-label="OpenAI model" value={openaiModel} onChange={(event) => { openaiImportRequest.current += 1; setOpenaiModel(event.target.value) }} disabled={openaiCreating} />
              <label htmlFor="openai-import">Import .env (OpenAI fields only)</label>
              <input id="openai-import" aria-label="Import OpenAI dotenv" type="file" accept=".env,.txt" disabled={openaiCreating} onChange={async (event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                const request = ++openaiImportRequest.current
                if (file.size > 65536) {
                  setOpenaiStatus('Import is too large; choose a file smaller than 64 KiB.')
                  return
                }
                try {
                  const config = parseOpenAIEnv(await file.text())
                  if (request !== openaiImportRequest.current) return
                  setOpenaiKey(config.apiKey)
                  setOpenaiModel(config.model)
                  setOpenaiStatus('OpenAI fields imported into the form; no file has been created.')
                } catch {
                  if (request !== openaiImportRequest.current) return
                  setOpenaiStatus('Import failed. Use only OPENAI_API_KEY and optional OPENAI_MODEL, without duplicate or invalid entries.')
                }
              }} />
              <div><button type="submit" disabled={openaiCreating || Boolean(distro) || environment?.runtime !== 'windows'}>Create OpenAI configuration</button></div>
              <p role="status">{openaiStatus}</p>
            </form>
          </div>
        )}

        {activeView === 'providers' && (
          <>
          <section className="inventory-view">
            <ProviderCatalogView candidate={providerCandidate} disabled={processRunning || openaiCreating}
              onResult={(result) => appendLog('system', result, result === 'finished'
                ? 'Provider catalogue source verified.' : 'Provider catalogue verification failed.')} />
            <h2>Providers listed by NeuroLink setup</h2>
            <p>Source: {accountTarget} (read-only discovery).</p>
            <p>This list may not include every supported provider. It does not show configured connections.</p>
            <p>Key and connection inventories are unavailable: discovery of these resources has not been verified.</p>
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
          </>
        )}

        {activeView === 'models' && (
          <section className="inventory-view">
            {(!modelStatistics || discoveredModels) && <h2>NeuroLink model registry (read-only)</h2>}
            <p>Source: {accountTarget} (read-only discovery). Model changes are not available here.</p>
            {(!modelStatistics || discoveredModels) && <p role="status">{modelStatus}</p>}
            {statisticsStatus && <p role="status">{statisticsStatus}</p>}
            <div className="model-operations">
              <ModelResolutionView key={JSON.stringify([cwd, distro, cliVersion, execution])}
                models={discoveredModels} cwd={cwd} distro={distro} execution={execution} disabled={cliBusy || !cliVersion} />
              <ModelComparisonView key={JSON.stringify(['compare', cwd, distro, cliVersion, execution])}
                models={discoveredModels} cwd={cwd} distro={distro} execution={execution} disabled={cliBusy || !cliVersion} />
              {(['search', 'best'] as const).map((mode) => <ModelRankingView key={JSON.stringify([mode, cwd, distro, cliVersion, execution])}
                mode={mode} models={discoveredModels} cwd={cwd} distro={distro} execution={execution} disabled={cliBusy || !cliVersion} />)}
            </div>
            {discoveredModels && discoveredModels.length > 0 && !discoveredModels.some((item) => matches([item.id, item.name, item.provider, ...item.aliases])) && <p>No models match the search.</p>}
            {discoveredModels && discoveredModels.length > 0 && (
              <table>
                <thead><tr><th>Model</th><th>Provider</th><th>Identifier</th><th>Aliases</th></tr></thead>
                <tbody>{discoveredModels.filter((item) => matches([item.id, item.name, item.provider, ...item.aliases])).map((item) => (
                  <tr key={`${item.provider}:${item.id}`}><td>{item.name}</td><td>{item.provider}</td><td>{item.id}</td><td>{item.aliases.join(', ') || 'None'}</td></tr>
                ))}</tbody>
              </table>
            )}
            {modelStatistics && <ModelStatisticsView statistics={modelStatistics} />}
          </section>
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
                <button type="button" onClick={runAdvanced} disabled={cliBusy || advancedUnavailable}>Run</button>
                <button type="button" className="secondary" onClick={() => void discoverCommandHelp()} disabled={cliBusy}>Discover commands</button>
                <button type="button" className="danger" onClick={cancel} disabled={!sessionId || cancelPending}>Cancel</button>
              </div>
              {advancedUnavailable && <p>Discover commands for the selected installation before running an advanced invocation.</p>}
              <p>Prompts without a line break may not appear. Native Windows cancellation terminates the command&apos;s owned process tree. Linux and WSL descendant cleanup is not verified.</p>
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
        <section hidden={activeView !== 'accounts'} className="inventory-view">
          <AccountStoreView key={JSON.stringify([cwd, distro, execution])} context={execution}
            source={accountTarget} disabled={cliBusy || openaiCreating}
            onResult={(result) => appendLog('system', result === 'failed' ? 'failed' : 'finished',
              result === 'failed' ? 'Account-store inspection failed.'
                : result === 'missing' ? 'Selected account store is missing.' : 'Stored account metadata read.')} />
        </section>
        <section hidden={activeView !== 'generate'}>
          <GenerationView key={JSON.stringify([cwd, distro, execution])} models={discoveredModels}
            disabled={cliBusy || execution.mode !== 'selected' || cliVersion !== '13.20.6'}
            running={processRunning && processSurface === 'generate'} cancelPending={cancelPending}
            source={accountTarget} onRun={generateContent} onCancel={() => void cancel()} />
          {activeView === 'generate' && <p className="generation-model-status" role="status">{modelStatus}</p>}
        </section>
      </section>

    </main>
  )
}

export default App
