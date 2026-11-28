import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { buildCliInvocation, parseTopLevelCommands, redactPreview, splitArgumentText } from './lib/cli'
import './App.css'

type View = 'run' | 'install' | 'config' | 'providers' | 'auth' | 'models'

interface EnvironmentStatus {
  runtime: 'windows' | 'linux' | 'wsl'
  node: string | null
  npm: string | null
  neurolink: string | null
  wsl_distributions: string[]
}

function App() {
  const [command, setCommand] = useState('generate')
  const [argumentText, setArgumentText] = useState('"Hello from NeuroLink GUI"')
  const [cwd, setCwd] = useState('')
  const [distro, setDistro] = useState('')
  const [help, setHelp] = useState('')
  const [commands, setCommands] = useState<string[]>([])
  const [output, setOutput] = useState('')
  const [status, setStatus] = useState('Ready')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<View>('install')
  const [environment, setEnvironment] = useState<EnvironmentStatus | null>(null)
  const [environmentStatus, setEnvironmentStatus] = useState('Checking local environment')
  const [providerName, setProviderName] = useState('openai')
  const [authProviderName, setAuthProviderName] = useState('anthropic')
  const [modelQuery, setModelQuery] = useState('')
  const [modelToResolve, setModelToResolve] = useState('')
  const [modelsToCompare, setModelsToCompare] = useState('')
  const [stdinText, setStdinText] = useState('')
  const unlistenRef = useRef<Array<() => void>>([])

  useEffect(() => {
    invoke<string>('discover_cli', {
      request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
    })
      .then((text) => {
        const discoveredCommands = parseTopLevelCommands(text)
        setHelp(text)
        setCommands(discoveredCommands)
        if (discoveredCommands.length > 0) {
          setCommand((current) => discoveredCommands.includes(current) ? current : discoveredCommands[0])
        }
        setStatus('Ready')
      })
      .catch((error) => {
        setStatus(String(error).includes('Unable to start') ? 'NeuroLink setup required' : 'Help unavailable')
        setCommands([])
        setHelp(redactPreview(String(error)))
      })
  }, [cwd, distro])

  useEffect(() => {
    invoke<EnvironmentStatus>('inspect_environment', { request: { distro: distro || null } })
      .then((result) => {
        setEnvironment(result)
        setEnvironmentStatus('Environment checked')
      })
      .catch((error) => {
        setEnvironment(null)
        setEnvironmentStatus(redactPreview(String(error)))
      })
  }, [distro])

  useEffect(() => () => {
    unlistenRef.current.forEach((unlisten) => unlisten())
  }, [])

  const run = async () => {
    setOutput('')
    setStatus('Running')
    unlistenRef.current.forEach((unlisten) => unlisten())
    unlistenRef.current = []
    const invocation = buildCliInvocation(command, argumentText, cwd || undefined, distro || undefined)
    try {
      const id = await invoke<string>('run_cli', {
        request: {
          executable: null,
          args: [invocation.command, ...invocation.args],
          cwd: invocation.cwd || null,
          distro: invocation.distro || null,
        },
      })
      setSessionId(id)
      const unlistenOutput = await listen<{ stream: 'stdout' | 'stderr'; text: string }>(
        `neurolink-output-${id}`,
        (event) => setOutput((current) => `${current}${event.payload.text}\n`),
      )
      const unlistenFinished = await listen<number | null>(`neurolink-finished-${id}`, (event) => {
        setStatus(event.payload === null ? 'Cancelled' : `Finished (exit ${event.payload})`)
        setSessionId(null)
      })
      unlistenRef.current = [unlistenOutput, unlistenFinished]
    } catch (error) {
      setStatus('Failed')
      setOutput(redactPreview(String(error)))
    }
  }

  const cancel = async () => {
    if (!sessionId) return
    await invoke('cancel_cli', { sessionId })
  }

  const sendInput = async () => {
    if (!sessionId || !stdinText.trim()) return
    try {
      await invoke('send_cli_input', { sessionId, input: stdinText })
      setStdinText('')
    } catch (error) {
      setOutput((current) => `${current}${redactPreview(String(error))}\n`)
    }
  }

  const loadHelp = async () => {
    setStatus('Loading command help')
    try {
      const text = await invoke<string>('discover_cli', {
        request: {
          executable: null,
          args: [command],
          cwd: cwd || null,
          distro: distro || null,
        },
      })
      setHelp(text)
      setStatus('Help loaded')
    } catch (error) {
      setStatus('Failed')
      setHelp(redactPreview(String(error)))
    }
  }

  const refreshEnvironment = async () => {
    setEnvironmentStatus('Checking local environment')
    try {
      const result = await invoke<EnvironmentStatus>('inspect_environment', { request: { distro: distro || null } })
      setEnvironment(result)
      setEnvironmentStatus('Environment checked')
    } catch (error) {
      setEnvironmentStatus(redactPreview(String(error)))
    }
  }

  const manageNeuroLink = async (action: 'install' | 'update' | 'uninstall') => {
    if (action === 'uninstall' && !window.confirm('Uninstall NeuroLink globally from the selected runtime?')) return
    setStatus(action === 'install' ? 'Installing NeuroLink' : action === 'update' ? 'Updating NeuroLink' : 'Uninstalling NeuroLink')
    setOutput('')
    try {
      const result = await invoke<string>('manage_neurolink', {
        request: { action, distro: distro || null },
      })
      setOutput(result)
      setStatus('Finished')
      await refreshEnvironment()
    } catch (error) {
      setStatus('Failed')
      setOutput(redactPreview(String(error)))
    }
  }

  const quickRun = async (selectedCommand: string, args: string[]) => {
    setCommand(selectedCommand)
    setArgumentText(args.join(' '))
    setActiveView('run')
    setOutput('')
    setStatus('Running')
    try {
      const id = await invoke<string>('run_cli', {
        request: {
          executable: null,
          args: [selectedCommand, ...args],
          cwd: cwd || null,
          distro: distro || null,
        },
      })
      setSessionId(id)
      const unlistenOutput = await listen<{ stream: 'stdout' | 'stderr'; text: string }>(
        `neurolink-output-${id}`,
        (event) => setOutput((current) => `${current}${event.payload.text}\n`),
      )
      const unlistenFinished = await listen<number | null>(`neurolink-finished-${id}`, (event) => {
        setStatus(event.payload === null ? 'Cancelled' : `Finished (exit ${event.payload})`)
        setSessionId(null)
      })
      unlistenRef.current = [unlistenOutput, unlistenFinished]
    } catch (error) {
      setStatus('Failed')
      setOutput(redactPreview(String(error)))
    }
  }

  return (
    <main className="app-shell">
      <aside>
        <div className="brand">
          <span className="brand-mark">N</span>
          <div><strong>NeuroLink</strong><small>Desktop</small></div>
        </div>
        <nav className="view-nav" aria-label="NeuroLink management">
          <button type="button" className={activeView === 'install' ? 'active' : ''} onClick={() => setActiveView('install')}>Installation</button>
          <button type="button" className={activeView === 'config' ? 'active' : ''} onClick={() => setActiveView('config')}>Configuration</button>
          <button type="button" className={activeView === 'providers' ? 'active' : ''} onClick={() => setActiveView('providers')}>Providers</button>
          <button type="button" className={activeView === 'auth' ? 'active' : ''} onClick={() => setActiveView('auth')}>Authentication</button>
          <button type="button" className={activeView === 'models' ? 'active' : ''} onClick={() => setActiveView('models')}>Models</button>
          <button type="button" className={activeView === 'run' ? 'active' : ''} onClick={() => setActiveView('run')}>Execute</button>
        </nav>
        <label htmlFor="command">Command</label>
        <select id="command" value={command} onChange={(event) => setCommand(event.target.value)} aria-label="NeuroLink command">
          {(commands.length > 0 ? commands : [command]).map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button type="button" className="secondary" onClick={loadHelp}>View CLI help</button>
        <label htmlFor="distro">WSL distribution</label>
        <input id="distro" value={distro} onChange={(event) => setDistro(event.target.value)} placeholder="Windows native (leave empty)" />
        <label htmlFor="cwd">Working directory</label>
        <input id="cwd" value={cwd} onChange={(event) => setCwd(event.target.value)} placeholder="Optional" />
      </aside>

      <section className="workspace">
        <header>
          <div><span className="eyebrow">Command</span><h1>{command}</h1></div>
          <span className={`status ${status === 'Running' ? 'running' : ''}`}>{status}</span>
        </header>

        {activeView === 'install' && (
          <div className="management-view">
            <section className="management-card">
              <div>
                <span className="eyebrow">Runtime</span>
                <h2>{environment?.runtime === 'wsl' ? `WSL — ${distro || 'default'}` : environment?.runtime === 'linux' ? 'Linux' : 'Windows'}</h2>
                <p>{environmentStatus}</p>
              </div>
              <button type="button" className="secondary" onClick={refreshEnvironment}>Refresh</button>
            </section>
            <div className="status-grid">
              <section><span>Node.js</span><strong>{environment?.node || 'Not found'}</strong></section>
              <section><span>npm</span><strong>{environment?.npm || 'Not found'}</strong></section>
              <section><span>NeuroLink</span><strong>{environment?.neurolink || 'Not installed'}</strong></section>
            </div>
            <section className="management-card actions-card">
              <button type="button" onClick={() => manageNeuroLink('install')} disabled={!environment?.npm}>Install locally</button>
              <button type="button" className="secondary" onClick={() => manageNeuroLink('update')} disabled={!environment?.neurolink}>Update</button>
              <button type="button" className="danger" onClick={() => manageNeuroLink('uninstall')} disabled={!environment?.neurolink}>Uninstall</button>
            </section>
          </div>
        )}

        {activeView === 'config' && (
          <div className="management-view compact-actions">
            <h2>Configuration</h2>
            <button type="button" onClick={() => quickRun('config', ['init'])}>Run setup wizard</button>
            <button type="button" className="secondary" onClick={() => quickRun('config', ['show'])}>Show configuration</button>
            <button type="button" className="secondary" onClick={() => quickRun('config', ['validate'])}>Validate</button>
            <button type="button" className="secondary" onClick={() => quickRun('config', ['export'])}>Export</button>
            <button type="button" className="danger" onClick={() => {
              if (window.confirm('Reset NeuroLink configuration to defaults?')) quickRun('config', ['reset'])
            }}>Reset</button>
          </div>
        )}

        {activeView === 'providers' && (
          <div className="management-view compact-actions">
            <h2>Providers</h2>
            <button type="button" onClick={() => quickRun('setup', ['--list'])}>List supported providers</button>
            <button type="button" className="secondary" onClick={() => quickRun('setup', ['--status'])}>Configuration status</button>
            <button type="button" className="secondary" onClick={() => quickRun('provider', ['status'])}>Provider connectivity</button>
            <button type="button" className="secondary" onClick={() => quickRun('get-best-provider', [])}>Best provider</button>
            <label htmlFor="provider-name">Provider setup</label>
            <input id="provider-name" value={providerName} onChange={(event) => setProviderName(event.target.value)} />
            <button type="button" onClick={() => quickRun('setup', [providerName])}>Configure</button>
            <button type="button" className="secondary" onClick={() => quickRun('setup', [providerName, '--check'])}>Check only</button>
          </div>
        )}

        {activeView === 'auth' && (
          <div className="management-view compact-actions">
            <h2>Authentication</h2>
            <button type="button" onClick={() => quickRun('auth', ['providers'])}>List auth providers</button>
            <button type="button" className="secondary" onClick={() => quickRun('auth', ['status'])}>Account status</button>
            <button type="button" className="secondary" onClick={() => quickRun('auth', ['list'])}>Authenticated accounts</button>
            <button type="button" className="danger" onClick={() => quickRun('auth', ['cleanup', '--force'])}>Cleanup expired accounts</button>
            <label htmlFor="auth-provider">Authentication provider</label>
            <input id="auth-provider" value={authProviderName} onChange={(event) => setAuthProviderName(event.target.value)} />
            <button type="button" onClick={() => quickRun('auth', ['login', authProviderName])}>Login</button>
            <button type="button" className="secondary" onClick={() => quickRun('auth', ['status', authProviderName])}>Status</button>
            <button type="button" className="danger" onClick={() => {
              if (window.confirm(`Logout ${authProviderName}?`)) quickRun('auth', ['logout', authProviderName])
            }}>Logout</button>
          </div>
        )}

        {activeView === 'models' && (
          <div className="management-view compact-actions">
            <h2>Models</h2>
            <button type="button" onClick={() => quickRun('models', ['list', '--format', 'json'])}>List models</button>
            <button type="button" className="secondary" onClick={() => quickRun('models', ['best'])}>Best model</button>
            <button type="button" className="secondary" onClick={() => quickRun('models', ['stats'])}>Registry stats</button>
            <label htmlFor="model-search">Search query</label>
            <input id="model-search" value={modelQuery} onChange={(event) => setModelQuery(event.target.value)} placeholder="coding, vision, reasoning..." />
            <button type="button" onClick={() => quickRun('models', ['search', modelQuery])} disabled={!modelQuery.trim()}>Search</button>
            <label htmlFor="model-resolve">Model alias</label>
            <input id="model-resolve" value={modelToResolve} onChange={(event) => setModelToResolve(event.target.value)} placeholder="Model name or alias" />
            <button type="button" className="secondary" onClick={() => quickRun('models', ['resolve', modelToResolve])} disabled={!modelToResolve.trim()}>Resolve</button>
            <label htmlFor="models-compare">Models to compare</label>
            <input id="models-compare" value={modelsToCompare} onChange={(event) => setModelsToCompare(event.target.value)} placeholder="model-a model-b" />
            <button type="button" className="secondary" onClick={() => {
              const models = splitArgumentText(modelsToCompare)
              if (models.length >= 2) quickRun('models', ['compare', ...models])
            }} disabled={splitArgumentText(modelsToCompare).length < 2}>Compare</button>
          </div>
        )}

        {activeView === 'run' && (
          <div className="composer">
            <label htmlFor="arguments">Arguments and options</label>
            <textarea
              id="arguments"
              value={argumentText}
              onChange={(event) => setArgumentText(event.target.value)}
              spellCheck={false}
              placeholder='Example: "Write a release note" --provider openai --format json'
            />
            <div className="actions">
              <button type="button" onClick={run} disabled={status === 'Running'}>Run</button>
              <button type="button" className="danger" onClick={cancel} disabled={!sessionId}>Cancel</button>
            </div>
            {sessionId && (
              <div className="interactive-input">
                <label htmlFor="stdin">Interactive response</label>
                <input
                  id="stdin"
                  value={stdinText}
                  onChange={(event) => setStdinText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') sendInput()
                  }}
                  placeholder="Answer a NeuroLink setup prompt"
                />
                <button type="button" className="secondary" onClick={sendInput}>Send</button>
              </div>
            )}
          </div>
        )}

        <div className="panels">
          <section>
            <h2>Output</h2>
            <pre>{output || 'No output yet.'}</pre>
          </section>
          <section>
            <h2>CLI help</h2>
            <pre>{help || 'Command help is loading.'}</pre>
          </section>
        </div>
      </section>
    </main>
  )
}

export default App
