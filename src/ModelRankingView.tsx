import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { redactPreview } from './lib/cli'
import { parseModelSearch, parseModelRecommendation, type DiscoveredModel, type RankedModel, type ModelRecommendation } from './lib/models'
import ModelDetailsTable from './ModelDetailsTable'
import { createCliRequest } from './lib/process'
import type { ExecutionContext } from './lib/installation'

interface Props {
  mode: 'search' | 'best'
  models: DiscoveredModel[] | null
  cwd: string
  distro: string
  disabled: boolean
  execution: ExecutionContext
}

export default function ModelRankingView({ mode, models, cwd, distro, disabled, execution }: Props) {
  const [useCase, setUseCase] = useState('')
  const [capability, setCapability] = useState('')
  const [maxCost, setMaxCost] = useState('')
  const [minContext, setMinContext] = useState('')
  const [maxContext, setMaxContext] = useState('')
  const [performance, setPerformance] = useState('')
  const [preferences, setPreferences] = useState({ costEffective: false, highQuality: false, preferLocal: false, vision: false, functionCalling: false })
  const [excluded, setExcluded] = useState<string[]>([])
  const [search, setSearch] = useState<RankedModel[] | null>(null)
  const [best, setBest] = useState<ModelRecommendation | null>(null)
  const [selected, setSelected] = useState(0)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])
  const clear = () => { setSearch(null); setBest(null); setStatus(''); setSelected(0); setPage(0) }
  const query = async (form: HTMLFormElement) => {
    const requestId = ++revision.current
    clear()
    if (!form.checkValidity()) {
      setStatus('Enter valid numeric preferences; context sizes must be whole tokens. Complete or clear unfinished numbers and retry.')
      return
    }
    const cost = maxCost === '' ? null : Number(maxCost)
    const minimum = minContext === '' ? null : Number(minContext)
    const maximum = maxContext === '' ? null : Number(maxContext)
    if (mode === 'search' && ((cost !== null && (!Number.isFinite(cost) || cost <= 0)) ||
        [minimum, maximum].some((value) => value !== null && (!Number.isSafeInteger(value) || value <= 0)))) {
      setStatus('Ranking thresholds must be positive; context sizes must be whole tokens. Leave blank for no preference.')
      return
    }
    setLoading(true)
    setStatus('Reading SDK model rankings')
    try {
      const text = await invoke<string>(mode === 'search' ? 'search_models' : 'recommend_model', {
        request: createCliRequest([], cwd, distro, execution),
        preferences: mode === 'search'
          ? { capability: capability || null, useCase: useCase || null, maxCost: cost, minContext: minimum, maxContext: maximum, performance: performance || null }
          : { useCase: useCase || null, ...preferences, excludeProviders: excluded },
      })
      if (requestId !== revision.current) return
      if (mode === 'search') {
        const result = parseModelSearch(text)
        setSearch(result)
        setStatus(result.length ? `${result.length} SDK-ranked models returned.` : 'NeuroLink returned no ranked models. Change the preferences and retry.')
      } else {
        setBest(parseModelRecommendation(text))
        setStatus('SDK recommendation loaded.')
      }
    } catch (error) {
      if (requestId === revision.current) setStatus(`Model ranking failed: ${redactPreview(String(error))}`)
    } finally {
      if (requestId === revision.current) setLoading(false)
    }
  }
  const useCases = ['coding', 'creative', 'analysis', 'reasoning', 'translation', 'summarization']
  if (mode === 'best') useCases.push('conversation')
  const returned = search ?? (best ? [best.recommended, ...best.alternatives] : [])
  const providers = [...new Set(models?.map((model) => model.provider) ?? [])].sort()
  return <details className="model-ranking model-resolution">
    <summary aria-label={mode === 'search' ? 'Search model rankings' : 'Model recommendation'}>{mode === 'search' ? 'Search' : 'Recommend'}</summary>
    <p>NeuroLink 13.20.6 SDK ranking preferences, not strict filters or capability/provider guarantees. Listed prices and SDK explanations are metadata, not billing or connection checks. Scores are not percentages.</p>
    <form aria-label={`${mode} model preferences`} noValidate onSubmit={(event) => { event.preventDefault(); void query(event.currentTarget) }}>
      <fieldset disabled={disabled || loading}>
        <label htmlFor={`${mode}-use-case`}>Preferred use case</label>
        <select id={`${mode}-use-case`} value={useCase} onChange={(event) => { setUseCase(event.target.value); clear() }}>
          <option value="">No use-case preference</option>
          {useCases.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        {mode === 'search' ? <>
          <label htmlFor="search-capability">Preferred capability</label>
          <select id="search-capability" value={capability} onChange={(event) => { setCapability(event.target.value); clear() }}>
            <option value="">No capability preference</option>
            {['vision', 'function', 'code', 'reasoning', 'multimodal', 'streaming', 'json'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <label htmlFor="search-max-cost">Preferred listed input + output rate ceiling (USD / 1K tokens)</label>
          <input id="search-max-cost" type="number" step="any" value={maxCost} onChange={(event) => { setMaxCost(event.target.value); clear() }} />
          <label htmlFor="search-min-context">Preferred minimum context (tokens)</label>
          <input id="search-min-context" type="number" value={minContext} onChange={(event) => { setMinContext(event.target.value); clear() }} />
          <label htmlFor="search-max-context">Preferred maximum context (tokens)</label>
          <input id="search-max-context" type="number" value={maxContext} onChange={(event) => { setMaxContext(event.target.value); clear() }} />
          <label htmlFor="search-performance">Preferred performance</label>
          <select id="search-performance" value={performance} onChange={(event) => { setPerformance(event.target.value); clear() }}>
            <option value="">No performance preference</option>
            {['fast', 'medium', 'slow', 'high', 'low'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </> : <>
          {([
            ['costEffective', 'Prefer cost-effective (SDK listed rate ceiling: USD 0.01 / 1K tokens)'],
            ['highQuality', 'Prefer high quality'], ['preferLocal', 'Prefer local models'],
            ['vision', 'Prefer vision capability'], ['functionCalling', 'Prefer function calling'],
          ] as const).map(([key, label]) => <label className="ranking-checkbox" key={key}>
            <input type="checkbox" checked={preferences[key]} onChange={(event) => {
              const checked = event.target.checked
              setPreferences((current) => ({ ...current, [key]: checked }))
              clear()
            }} />{label}
          </label>)}
          <label htmlFor="best-excluded-providers">Providers to down-rank (Ctrl/Command for multiple)</label>
          <select id="best-excluded-providers" multiple size={4} value={excluded} disabled={!providers.length}
            onChange={(event) => { setExcluded([...event.target.selectedOptions].map((option) => option.value)); clear() }}>
            {providers.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
          </select>
          {!providers.length && <p>Load the registry to choose provider preferences.</p>}
        </>}
      </fieldset>
      <button type="submit" disabled={disabled || loading}>{mode === 'search' ? 'Search model rankings' : 'Recommend a model'}</button>
    </form>
    {status && <p role="status">{status}</p>}
    {search !== null && search.length > 0 && <>
      <table aria-label="Model search ranking">
        <thead><tr><th scope="col">Identifier / provider</th><th scope="col">SDK score</th><th scope="col">SDK match reasons</th></tr></thead>
        <tbody>{search.slice(page * 10, page * 10 + 10).map((model, index) => <tr key={index}>
          <th scope="row">{model.id} / {model.provider}</th><td>{model.relevanceScore}</td><td>{model.matchReasons.join('; ') || 'None returned'}</td>
        </tr>)}</tbody>
      </table>
      {search.length > 10 && <div className="ranking-pages">
        <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous search results</button>
        <span>Page {page + 1} of {Math.ceil(search.length / 10)}</span>
        <button disabled={(page + 1) * 10 >= search.length} onClick={() => setPage(page + 1)}>Next search results</button>
      </div>}
    </>}
    {best && <>
      <table aria-label="Model recommendation ranking">
        <thead><tr><th scope="col">SDK position</th><th scope="col">Identifier / provider</th><th scope="col">SDK score</th></tr></thead>
        <tbody>{returned.map((model, index) => <tr key={index}><th scope="row">{index === 0 ? 'Recommended' : `Alternative ${index}`}</th>
          <td>{model.id} / {model.provider}</td><td>{index === 0 ? best.score : 'Not returned'}</td></tr>)}</tbody>
      </table>
      <h3>SDK explanation (unverified)</h3>
      <ul>{best.reasoning.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
      {!best.reasoning.length && <p>No explanation returned.</p>}
    </>}
    {returned.length > 0 && <>
      <label htmlFor={`${mode}-detail-model`}>Full returned model details</label>
      <select id={`${mode}-detail-model`} value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
        {returned.map((model, index) => <option key={index} value={index}>{model.name} - {model.id} ({model.provider}){best && index > 0 ? ` - alternative ${index}` : ''}</option>)}
      </select>
      <ModelDetailsTable model={returned[selected]} label={`${mode === 'search' ? 'Search' : 'Recommendation'} model details`} />
    </>}
  </details>
}
