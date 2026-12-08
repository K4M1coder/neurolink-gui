import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { redactPreview } from './lib/cli'
import { parseModelComparison, type DiscoveredModel, type ModelComparison } from './lib/models'
import ModelDetailsTable from './ModelDetailsTable'
import { createCliRequest } from './lib/process'
import type { ExecutionContext } from './lib/installation'

interface Props {
  models: DiscoveredModel[] | null
  cwd: string
  distro: string
  disabled: boolean
  execution: ExecutionContext
}

export default function ModelComparisonView({ models, cwd, distro, disabled, execution }: Props) {
  const [reference, setReference] = useState('')
  const [references, setReferences] = useState<string[]>([])
  const [result, setResult] = useState<ModelComparison | null>(null)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])
  const add = () => {
    if (!reference.trim()) { setStatus('Enter a model name or alias.'); return }
    setReferences([...references, reference.trim()])
    setReference('')
    setResult(null)
    setStatus('')
  }
  const compare = async () => {
    const requestId = ++revision.current
    setResult(null)
    if (!references.length) { setStatus('Add at least one model to compare.'); return }
    setLoading(true)
    setStatus('Comparing registry metadata')
    try {
      const text = await invoke<string>('compare_models', {
        request: createCliRequest([], cwd, distro, execution),
        models: references,
      })
      if (requestId !== revision.current) return
      setResult(parseModelComparison(text, references.length))
      setStatus('Model comparison loaded.')
    } catch (error) {
      if (requestId === revision.current) setStatus(`Model comparison failed: ${redactPreview(String(error))}`)
    } finally {
      if (requestId === revision.current) setLoading(false)
    }
  }
  return <details className="model-comparison model-resolution">
    <summary aria-label="Compare models">Compare</summary>
    <p>Compare NeuroLink 13.20.6 registry metadata. Price extremes use listed input plus output rates, not billed usage or a connection test.</p>
    <form onSubmit={(event) => { event.preventDefault(); add() }}>
      <label htmlFor="comparison-registry">Registry model to add</label>
      <select id="comparison-registry" value={models?.some((model) => model.id === reference) ? reference : ''} disabled={disabled || loading}
        onChange={(event) => setReference(event.target.value)}>
        <option value="">{models?.length ? 'Choose a loaded model' : 'Load the registry to choose a model'}</option>
        {models?.map((model) => <option key={`${model.provider}:${model.id}`} value={model.id}>{model.name} ({model.provider})</option>)}
      </select>
      <label htmlFor="comparison-reference">Model name or alias to add</label>
      <input id="comparison-reference" value={reference} onChange={(event) => setReference(event.target.value)} disabled={disabled || loading} />
      <button type="submit" disabled={disabled || loading}>Add model</button>
    </form>
    <ul aria-label="Selected comparison references">
      {references.map((item, index) => <li key={index}>
        <span>{item}</span>
        <button disabled={disabled || loading} onClick={() => {
          setReferences(references.filter((_, position) => position !== index))
          setResult(null)
          setStatus('')
        }}>Remove reference {index + 1}</button>
      </li>)}
    </ul>
    <button disabled={disabled || loading} onClick={() => { void compare() }}>Compare selected models</button>
    {status && <p role="status">{status}</p>}
    {result && <>
      <table aria-label="Comparison price and context">
        <thead><tr><th scope="col">SDK measure</th><th scope="col">Model identifier</th></tr></thead>
        <tbody>{[
          ['Lowest listed input + output rate', result.summary.pricing.cheapest],
          ['Highest listed input + output rate', result.summary.pricing.mostExpensive],
          ['Largest context', result.summary.contextSize.largest],
          ['Smallest context', result.summary.contextSize.smallest],
        ].map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody>
      </table>
      <table aria-label="Comparison capabilities">
        <thead><tr><th scope="col">Capability</th><th scope="col">Supporting identifiers</th><th scope="col">Count</th></tr></thead>
        <tbody>{result.summary.capabilities.map((row) => <tr key={row.capability}><th scope="row">{row.capability}</th><td>{row.supportedBy.join(', ') || 'None declared'}</td><td>{row.count}</td></tr>)}</tbody>
      </table>
      <table aria-label="Comparison performance">
        <thead><tr><th scope="col">SDK group</th><th scope="col">Model identifiers</th></tr></thead>
        <tbody>{result.summary.performance.map((row) => <tr key={row.type}><th scope="row">{row.type}</th><td>{row.models.join(', ') || 'None declared'}</td></tr>)}</tbody>
      </table>
      {result.models.map((model, index) => <section key={index}>
        <h3>{model.name} ({model.provider})</h3>
        <ModelDetailsTable model={model} label={`Compared model details ${index + 1}`} />
      </section>)}
    </>}
  </details>
}
