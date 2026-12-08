import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { redactPreview } from './lib/cli'
import { parseInstallationOutcome, type InspectedInstallation, type InstallationRuntime } from './lib/installation'

interface Props {
  runtime: 'windows' | 'linux' | 'wsl' | null
  distro: string
  disabled: boolean
  initialCandidate?: InspectedInstallation | null
  onCandidateChange?: (candidate: InspectedInstallation | null) => void
}

export default function InstallationDiscoveryView({ runtime, distro, disabled, initialCandidate, onCandidateChange }: Props) {
  const [node, setNode] = useState(initialCandidate?.node ?? '')
  const [packagePath, setPackagePath] = useState(initialCandidate?.package ?? '')
  const [found, setFound] = useState<InspectedInstallation | null>(initialCandidate ?? null)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])
  const selected: InstallationRuntime | null = distro
    ? { kind: 'wsl', distribution: distro }
    : runtime === 'windows' ? { kind: 'windows_native' }
      : runtime === 'linux' ? { kind: 'linux_native' } : null
  const busy = disabled || loading || selected === null
  const clear = () => { revision.current += 1; setFound(null); onCandidateChange?.(null); setStatus('') }
  const inspect = async () => {
    const requestId = ++revision.current
    setFound(null)
    onCandidateChange?.(null)
    if (!selected || !node.trim() || !packagePath.trim()) {
      setStatus('Choose a known runtime and enter both absolute paths, then retry.')
      return
    }
    setLoading(true)
    setStatus('Inspecting the selected candidate')
    try {
      const response = await invoke<unknown>('inspect_installation', {
        selection: { runtime: selected, node, package: packagePath },
      })
      if (requestId !== revision.current) return
      const outcome = parseInstallationOutcome(response, selected)
      if (outcome.status === 'found') {
        setFound(outcome)
        onCandidateChange?.(outcome)
        setStatus('Candidate inspected. Inspection alone does not change the CLI execution target.')
      } else {
        setStatus(`${outcome.status}: ${outcome.message}. Check the selection and retry.`)
      }
    } catch (error) {
      if (requestId === revision.current) setStatus(`Installation inspection failed: ${redactPreview(String(error))}`)
    } finally {
      if (requestId === revision.current) setLoading(false)
    }
  }
  return <section className="installation-candidate" aria-label="Installation candidate inspection">
    <h2>Inspect a NeuroLink installation</h2>
    <p>Choose a trusted Node executable and a package directory in {distro ? `WSL ${distro}` : runtime ?? 'a known runtime'}.
      Inspection does not run the NeuroLink CLI, test connections or activate this candidate.</p>
    <form aria-label="Installation inspection paths" onSubmit={(event) => { event.preventDefault(); void inspect() }}>
      <label htmlFor="installation-node">Node executable path</label>
      <input id="installation-node" value={node} required disabled={busy} autoComplete="off" spellCheck={false}
        placeholder={selected?.kind === 'windows_native' ? 'C:\\Program Files\\nodejs\\node.exe' : '/usr/bin/node'}
        onChange={(event) => { setNode(event.target.value); clear() }} />
      <label htmlFor="installation-package">NeuroLink package directory</label>
      <input id="installation-package" value={packagePath} required disabled={busy} autoComplete="off" spellCheck={false}
        onChange={(event) => { setPackagePath(event.target.value); clear() }} />
      <button disabled={busy}>Inspect installation</button>
    </form>
    {status && <p role="status">{status}</p>}
    {!selected && <p>Refresh the environment or choose a WSL distribution before inspecting.</p>}
    {found && <table aria-label="Inspected installation candidate">
      <thead><tr><th scope="col">Property</th><th scope="col">Inspected value</th></tr></thead>
      <tbody>{[
        ['Runtime', found.runtime.kind === 'wsl' ? `WSL ${found.runtime.distribution}` : found.runtime.kind],
        ['Node executable', found.node], ['Package directory', found.package],
        ['CLI entry (inspection only)', found.entry], ['Package', found.name], ['Version (not compatibility)', found.version],
      ].map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
    </table>}
  </section>
}
