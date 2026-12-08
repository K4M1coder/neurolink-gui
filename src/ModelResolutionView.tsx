import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { redactPreview } from './lib/cli'
import { parseResolvedModel, type DiscoveredModel, type ResolvedModel } from './lib/models'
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

export default function ModelResolutionView({ models, cwd, distro, disabled, execution }: Props) {
  const [reference, setReference] = useState('')
  const [result, setResult] = useState<ResolvedModel | null>(null)
  const [resolvedFor, setResolvedFor] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef(0)
  useEffect(() => () => { request.current += 1 }, [])

  const resolve = async () => {
    const revision = ++request.current
    setResult(null)
    if (!reference.trim()) {
      setLoading(false)
      setStatus('Enter a model name or alias.')
      return
    }
    setResolvedFor(reference)
    setLoading(true)
    setStatus('Resolving model reference')
    try {
      const text = await invoke<string>('resolve_model', {
        request: createCliRequest([], cwd, distro, execution),
        model: reference,
      })
      if (revision !== request.current) return
      setResult(parseResolvedModel(text))
      setStatus('Model details loaded.')
    } catch (error) {
      if (revision !== request.current) return
      setStatus(`Model resolution failed: ${redactPreview(String(error))}`)
    } finally {
      if (revision === request.current) setLoading(false)
    }
  }

  return (
    <details className="model-resolution">
      <summary>Model details</summary>
      <p>Resolve a NeuroLink 13.20.6 registry name or alias. Listed rates and rounded limits are SDK metadata, not a connection or billing test.</p>
      <form onSubmit={(event) => { event.preventDefault(); void resolve() }}>
        <label htmlFor="registry-model">Registry model</label>
        <select id="registry-model" value={models?.some((model) => model.id === reference) ? reference : ''} disabled={disabled || loading}
          onChange={(event) => setReference(event.target.value)}>
          <option value="">{models?.length ? 'Choose a loaded model' : 'Load the registry to choose a model'}</option>
          {models?.map((model) => <option key={`${model.provider}:${model.id}`} value={model.id}>{model.name} ({model.provider})</option>)}
        </select>
        <label htmlFor="model-reference">Model name or alias</label>
        <input id="model-reference" value={reference} onChange={(event) => setReference(event.target.value)} disabled={disabled} />
        <button type="submit" disabled={disabled || loading}>Resolve model</button>
      </form>
      {status && <p role="status">{status}</p>}
      {result && <>
        <h3>Details for {resolvedFor}</h3>
        <ModelDetailsTable model={result} label="Resolved model details" />
      </>}
    </details>
  )
}
