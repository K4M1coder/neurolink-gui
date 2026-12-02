import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import {
  buildCliInvocation,
  parseTopLevelCommands,
  redactPreview,
} from './lib/cli'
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
  const [stdinText, setStdinText] = useState('')
  const unlistenRef = useRef<Array<() => void>>([])

  const [configFiles, setConfigFiles] = useState<string[]>([])
  const [configPath, setConfigPath] = useState('')
  const [configContent, setConfigContent] = useState('')
  const [configStatus, setConfigStatus] = useState('No configuration loaded')

  const [query, setQuery] = useState('')
  const [logFilter, setLogFilter] = useState<'all' | ActivityLog['status']>('all')
  const [editorKind, setEditorKind] = useState<EditorKind | null>(null)
  const [editorId, setEditorId] = useState<string | null>(null)
  const [editor, setEditor] = useState<Record<string, string>>({})

  useEffect(() => saveInventory(inventory), [inventory])
  useEffect(() => saveLogs(logs), [logs])

  useEffect(() => {
    invoke<string>('discover_cli', {
      request: { executable: null, args: [], cwd: cwd || null, distro: distro || null },
    })
      .then((text) => {
        const discovered = parseTopLevelCommands(text)
        setHelp(text)
        setCommands(discovered)
        setCommand((current) => discovered.includes(current) ? current : discovered[0] || 'generate')
      })
      .catch((error) => setHelp(redactPreview(String(error))))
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

  useEffect(() => () => unlistenRef.current.forEach((unlisten) => unlisten()), [])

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
    setActiveView('execute')
    setCommand(selectedCommand)
    setArgumentText(args.join(' '))
    setOutput('')
    setStatus('Running')
    appendLog(category, 'running', `${selectedCommand} ${args.join(' ')}`)
    unlistenRef.current.forEach((unlisten) => unlisten())
    unlistenRef.current = []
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
        const finishedStatus = event.payload === null ? 'Cancelled' : 'Finished'
        setStatus(event.payload === null ? 'Cancelled' : `Finished (exit ${event.payload})`)
        setSessionId(null)
        appendLog(
          category,
          finishedStatus === 'Cancelled' ? 'cancelled' : 'finished',
          `${selectedCommand} completed`,
          event.payload ?? undefined,
        )
      })
      unlistenRef.current = [unlistenOutput, unlistenFinished]
    } catch (error) {
      setStatus('Failed')
      const message = redactPreview(String(error))
      setOutput(message)
      appendLog(category, 'failed', message)
    }
  }

  const cancel = async () => {
    if (!sessionId) return
    await invoke('cancel_cli', { sessionId })
  }

  const sendInput = async () => {
    if (!sessionId || !stdinText.trim()) return
    await invoke('send_cli_input', { sessionId, input: stdinText })
    setStdinText('')
  }

  const runAdvanced = async () => {
    const invocation = buildCliInvocation(command, argumentText, cwd || undefined, distro || undefined)
    await runInvocation(invocation.command, invocation.args)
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
      appendLog('installation', 'finished', `NeuroLink ${action} completed`)
      await refreshEnvironment()
    } catch (error) {
      const message = redactPreview(String(error))
      setStatus('Failed')
      setOutput(message)
      appendLog('installation', 'failed', message)
    }
  }

  const discoverConfigFiles = async () => {
    setConfigStatus('Discovering configuration files')
    try {
      const files = await invoke<string[]>('list_config_files', {
        request: { path: null, content: null, distro: distro || null },
      })
      setConfigFiles(files)
      setConfigStatus(files.length ? `${files.length} configuration file(s) found` : 'No configuration file found')
      if (files.length && !configPath) setConfigPath(files[0])
    } catch (error) {
      setConfigStatus(redactPreview(String(error)))
    }
  }

  const readConfig = async (path = configPath) => {
    if (!path) return
    setConfigStatus('Loading configuration')
    try {
      const document = await invoke<ConfigDocument>('read_config', {
        request: { path, content: null, distro: distro || null },
      })
      setConfigPath(document.path)
      setConfigContent(document.content)
      setConfigStatus('Configuration loaded')
    } catch (error) {
      setConfigStatus(redactPreview(String(error)))
    }
  }

  const writeConfig = async () => {
    if (!configPath) return
    setConfigStatus('Validating and saving')
    try {
      const result = await invoke<ConfigWriteResult>('write_config', {
        request: { path: configPath, content: configContent, distro: distro || null },
      })
      setConfigStatus(result.backup_path ? `Saved; backup: ${result.backup_path}` : 'Saved')
      appendLog('configuration', 'finished', `Saved ${result.path}`)
    } catch (error) {
      const message = redactPreview(String(error))
      setConfigStatus(message)
      appendLog('configuration', 'failed', message)
    }
  }

  const openEditor = (kind: EditorKind, id: string | null = null) => {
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
    appendLog('system', 'finished', `${editorKind} ${editorId ? 'updated' : 'created'}`)
    setEditorKind(null)
  }

  const deleteRecord = (kind: EditorKind, id: string, label: string) => {
    if (!window.confirm(`Delete ${label}?`)) return
    setInventory((current) => {
      if (kind === 'account') return { ...current, accounts: removeRecord(current.accounts, id) }
      if (kind === 'key') return { ...current, keys: removeRecord(current.keys, id) }
      if (kind === 'provider') return { ...current, providers: removeRecord(current.providers, id) }
      if (kind === 'connection') return { ...current, connections: removeRecord(current.connections, id) }
      return { ...current, models: removeRecord(current.models, id) }
    })
    appendLog('system', 'finished', `${kind} deleted`)
  }

  const matches = (values: string[]) => values.some((value) => value.toLowerCase().includes(query.toLowerCase()))
  const filteredLogs = logs.filter((item) =>
    (logFilter === 'all' || item.status === logFilter) &&
    (!query || matches([item.message, item.category, item.runtime, item.status]))
  )

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `neurolink-logs-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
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
        <input id="distro" value={distro} onChange={(event) => setDistro(event.target.value)} placeholder="Windows native (leave empty)" />
        <label htmlFor="cwd">Working directory</label>
        <input id="cwd" value={cwd} onChange={(event) => setCwd(event.target.value)} placeholder="Optional" />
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
              <button type="button" className="secondary" onClick={() => runInvocation('auth', ['list'], 'process')}>Sync accounts</button>
              <button type="button" className="secondary" onClick={() => runInvocation('auth', ['status'], 'process')}>Check status</button>
            </>
          )}
          {activeView === 'providers' && (
            <>
              <button type="button" className="secondary" onClick={() => runInvocation('setup', ['--list'], 'process')}>Discover providers</button>
              <button type="button" className="secondary" onClick={() => runInvocation('provider', ['status'], 'process')}>Check connectivity</button>
            </>
          )}
          {activeView === 'models' && (
            <>
              <button type="button" className="secondary" onClick={() => runInvocation('models', ['list', '--format', 'json'], 'process')}>List from CLI</button>
              <button type="button" className="secondary" onClick={() => runInvocation('models', ['stats'], 'process')}>Registry stats</button>
            </>
          )}
          {activeView === 'logs' && (
            <>
              <input aria-label="Search logs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search logs..." />
              <select aria-label="Log status" value={logFilter} onChange={(event) => setLogFilter(event.target.value as typeof logFilter)}>
                <option value="all">All statuses</option><option value="running">Running</option><option value="finished">Finished</option><option value="failed">Failed</option><option value="cancelled">Cancelled</option>
              </select>
              <button type="button" className="secondary" onClick={exportLogs}>Export</button>
              <button type="button" className="danger" onClick={() => { if (window.confirm('Clear all activity logs?')) setLogs([]) }}>Clear</button>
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
              <button type="button" onClick={() => manageNeuroLink('install')} disabled={!environment?.npm}>Install</button>
              <button type="button" className="secondary" onClick={() => manageNeuroLink('update')} disabled={!environment?.neurolink}>Update</button>
              <button type="button" className="danger" onClick={() => manageNeuroLink('uninstall')} disabled={!environment?.neurolink}>Uninstall</button>
            </section>
          </div>
        )}

        {activeView === 'config' && (
          <div className="config-view">
            <div className="config-controls">
              <button type="button" className="secondary" onClick={discoverConfigFiles}>Discover files</button>
              <select value={configPath} onChange={(event) => setConfigPath(event.target.value)}>
                <option value="">Select a configuration file</option>
                {configFiles.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
              <input value={configPath} onChange={(event) => setConfigPath(event.target.value)} aria-label="Configuration file path" placeholder="Explicit config path" />
              <button type="button" onClick={() => readConfig()} disabled={!configPath}>Open</button>
              <button type="button" className="secondary" onClick={writeConfig} disabled={!configPath || !configContent}>Save with backup</button>
            </div>
            <p className="config-status">{configStatus}</p>
            <textarea className="config-editor" value={configContent} onChange={(event) => setConfigContent(event.target.value)} spellCheck={false} aria-label="Configuration file content" />
            <div className="config-actions">
              <label className="file-action">
                Import file
                <input
                  type="file"
                  accept=".json,.yaml,.yml,.txt"
                  onChange={async (event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    setConfigContent(await file.text())
                    setConfigStatus(`Imported ${file.name}; review and save`)
                  }}
                />
              </label>
              <button type="button" className="secondary" onClick={() => {
                if (!configContent) return
                const extension = configPath.toLowerCase().endsWith('.json') ? 'json' : 'yaml'
                const blob = new Blob([configContent], { type: extension === 'json' ? 'application/json' : 'application/yaml' })
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = `neurolink-config.${extension}`
                link.click()
                URL.revokeObjectURL(url)
              }} disabled={!configContent}>Export file</button>
              <button type="button" className="secondary" onClick={() => runInvocation('config', ['validate'], 'configuration')}>Validate through CLI</button>
              <button type="button" className="secondary" onClick={() => runInvocation('config', ['export'], 'configuration')}>Export via CLI</button>
              <button type="button" className="danger" onClick={() => {
                if (window.confirm('Reset NeuroLink configuration to defaults?')) runInvocation('config', ['reset'], 'configuration')
              }}>Reset through CLI</button>
            </div>
          </div>
        )}

        {activeView === 'accounts' && (
          <InventoryTable
            title="Users & accounts"
            rows={inventory.accounts.filter((item) => matches([item.name, item.provider, item.status, item.role]))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Role', 'Status']}
            render={(item) => [item.name, item.provider, item.role, item.status]}
            onAdd={() => openEditor('account')}
            onEdit={(item) => openEditor('account', item.id)}
            onDelete={(item) => deleteRecord('account', item.id, item.name)}
          />
        )}

        {activeView === 'keys' && (
          <InventoryTable
            title="API key references"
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
          <InventoryTable
            title="Providers"
            rows={inventory.providers.filter((item) => matches([item.name, item.status, item.baseUrl, item.authReference]))}
            empty={tableEmpty}
            columns={['Name', 'Status', 'Base URL', 'Auth reference']}
            render={(item) => [item.name, item.status, item.baseUrl || 'Default', item.authReference || 'None']}
            onAdd={() => openEditor('provider')}
            onEdit={(item) => openEditor('provider', item.id)}
            onDelete={(item) => deleteRecord('provider', item.id, item.name)}
          />
        )}

        {activeView === 'connections' && (
          <InventoryTable
            title="Connections"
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
          <InventoryTable
            title="Models"
            rows={inventory.models.filter((item) => matches([item.name, item.provider, item.alias, item.enabled ? 'enabled' : 'disabled']))}
            empty={tableEmpty}
            columns={['Name', 'Provider', 'Alias', 'Enabled']}
            render={(item) => [item.name, item.provider, item.alias || 'None', item.enabled ? 'Yes' : 'No']}
            onAdd={() => openEditor('model')}
            onEdit={(item) => openEditor('model', item.id)}
            onDelete={(item) => deleteRecord('model', item.id, item.name)}
          />
        )}

        {activeView === 'logs' && (
          <div className="logs-view">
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
                <button type="button" onClick={runAdvanced} disabled={status === 'Running'}>Run</button>
                <button type="button" className="danger" onClick={cancel} disabled={!sessionId}>Cancel</button>
              </div>
              {sessionId && (
                <div className="interactive-input">
                  <label htmlFor="stdin">Interactive response</label>
                  <input id="stdin" value={stdinText} onChange={(event) => setStdinText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') sendInput() }} />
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
          <section className="dialog" role="dialog" aria-modal="true" aria-label={`${editorId ? 'Edit' : 'Create'} ${editorKind}`}>
            <h2>{editorId ? 'Edit' : 'Create'} {editorKind}</h2>
            {editorKind === 'key' && <p className="secret-note">Only environment-variable references are stored. Never enter a secret value.</p>}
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
      <div className="inventory-heading"><h2>{title}</h2><button type="button" onClick={onAdd}>Create</button></div>
      {rows.length === 0 ? <p className="empty">{empty}</p> : (
        <table>
          <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}<th>Actions</th></tr></thead>
          <tbody>{rows.map((item) => (
            <tr key={item.id}>
              {render(item).map((value, index) => <td key={columns[index]}>{value}</td>)}
              <td className="row-actions"><button type="button" className="secondary" onClick={() => onEdit(item)}>Edit</button><button type="button" className="danger" onClick={() => onDelete(item)}>Delete</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  )
}

export default App
