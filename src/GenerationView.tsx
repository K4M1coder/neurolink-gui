import { useEffect, useRef, useState } from 'react'
import { buildGenerationArgs, textGenerationModels, type GenerationDraft, type GenerationOutcome, type GenerationResult } from './lib/generation'
import type { DiscoveredModel } from './lib/models'

interface Props {
  models: DiscoveredModel[] | null
  disabled: boolean
  running: boolean
  cancelPending: boolean
  source: string
  onRun: (draft: GenerationDraft) => Promise<GenerationOutcome>
  onCancel: () => void
}

export default function GenerationView({ models, disabled, running, cancelPending, source, onRun, onCancel }: Props) {
  const [prompt, setPrompt] = useState('')
  const [system, setSystem] = useState('')
  const [provider, setProvider] = useState('')
  const [model, setModel] = useState('')
  const [temperature, setTemperature] = useState('0.7')
  const [maxTokens, setMaxTokens] = useState('1000')
  const [result, setResult] = useState<GenerationResult | null>(null)
  const [status, setStatus] = useState('')
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])
  const available = textGenerationModels(models ?? [])
  const providers = [...new Set(available.map((item) => item.provider))].sort()
  const choices = available.filter((item) => !provider || item.provider === provider)
  const selected = choices.find((item) => JSON.stringify([item.provider, item.id]) === model)
  const clear = () => { setResult(null); setStatus('') }
  const submit = async (form: HTMLFormElement) => {
    if (disabled || running) return
    if (!form.checkValidity() || !selected) {
      setStatus('Complete the prompt, choose a loaded text model and enter valid numbers.')
      return
    }
    const draft = { prompt, system, model: selected.id, provider: selected.provider, temperature: Number(temperature), maxTokens: Number(maxTokens) }
    try {
      buildGenerationArgs(draft, available)
    } catch {
      setStatus('Enter a prompt, a loaded text model and valid generation settings within the 8 KiB input limit.')
      return
    }
    if (!window.confirm(`Send the prompt and system instructions to NeuroLink using ${selected.provider}/${selected.id}? This may initialize configured integrations, contact the provider and incur charges.`)) return
    const request = ++revision.current
    clear()
    setStatus('Generating content')
    try {
      const outcome = await onRun(draft)
      if (request !== revision.current) return
      if (outcome.status === 'finished') {
        setResult(outcome.result)
        setStatus('Generation completed.')
      } else if (outcome.status === 'cancelled') {
        setStatus('Generation cancelled.')
      } else {
        setStatus(outcome.reason === 'output-limit'
          ? 'Generation output exceeded the 8 MiB GUI limit. Reduce the requested output and retry.'
          : 'Generation failed or result unavailable. Check the selected installation and provider configuration before retrying.')
      }
    } catch {
      if (request === revision.current) setStatus('Generation failed or result unavailable.')
    }
  }
  return <div className="generation-view">
    <h2>Generate text</h2>
    <p className="generation-source">CLI target: {source}</p>
    <p>Activate a 13.20.6 installation and load its model registry first. This form uses general/reasoning registry models;
      metadata is not a connection test. Tools and internal fallback are disabled. Media, attachments and streaming are not enabled here.</p>
    <form aria-label="Text generation settings" onSubmit={(event) => { event.preventDefault(); void submit(event.currentTarget) }}>
      <fieldset disabled={disabled || running}>
        <label htmlFor="generation-provider">Registry provider filter</label>
        <select id="generation-provider" value={provider} onChange={(event) => { setProvider(event.target.value); setModel(''); clear() }}>
          <option value="">All text registry providers</option>
          {providers.map((item) => <option key={item}>{item}</option>)}
        </select>
        <label htmlFor="generation-model">Text model</label>
        <select id="generation-model" value={selected ? model : ''} required onChange={(event) => { setModel(event.target.value); clear() }}>
          <option value="">Choose a loaded text model</option>
          {choices.map((item) => <option key={JSON.stringify([item.provider, item.id])} value={JSON.stringify([item.provider, item.id])}>{item.name} ({item.id}, {item.provider})</option>)}
        </select>
        <p>Request provider: {selected?.provider ?? 'choose a model'}</p>
        <label htmlFor="generation-prompt">Prompt</label>
        <textarea id="generation-prompt" value={prompt} required onChange={(event) => { setPrompt(event.target.value); clear() }} />
        <label htmlFor="generation-system">System instructions (optional)</label>
        <textarea id="generation-system" value={system} onChange={(event) => { setSystem(event.target.value); clear() }} />
        <p>Combined prompt and system instructions: at most 8 KiB UTF-8. Content is not saved in activity logs.</p>
        <label htmlFor="generation-temperature">Creativity (0 to 1)</label>
        <input id="generation-temperature" type="number" min="0" max="1" step="any" required value={temperature} onChange={(event) => { setTemperature(event.target.value); clear() }} />
        <label htmlFor="generation-tokens">Maximum output tokens</label>
        <input id="generation-tokens" type="number" min="1" step="1" required value={maxTokens} onChange={(event) => { setMaxTokens(event.target.value); clear() }} />
      </fieldset>
      <div className="execution-actions">
        <button type="submit" disabled={disabled || running || !selected}>Generate content</button>
        <button type="button" className="danger" disabled={!running || cancelPending} onClick={onCancel}>Cancel generation</button>
      </div>
    </form>
    {status && <p role="status">{cancelPending && running ? 'Cancelling generation' : status}</p>}
    {result && <section aria-label="Generation result">
      <h2>Generated content</h2>
      <dl><dt>SDK-reported provider</dt><dd>{result.provider ?? 'Not reported'}</dd>
        <dt>SDK-reported model</dt><dd>{result.model ?? 'Not reported'}</dd></dl>
      <div className="generated-text" role="region" aria-label="Generated content">{result.content}</div>
    </section>}
  </div>
}
