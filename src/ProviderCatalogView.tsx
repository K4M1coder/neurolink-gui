import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { InspectedInstallation } from './lib/installation'
import { parseProviderCatalog, type ProviderCatalogSnapshot, type ProviderEnvironment } from './lib/provider-catalog'

interface Props {
  candidate: InspectedInstallation | null
  disabled: boolean
  onResult?: (status: 'finished' | 'failed') => void
}

function describeEnvironment(field: string, value: Exclude<ProviderEnvironment[keyof ProviderEnvironment], undefined>): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map((item) => Array.isArray(item) ? `(${item.join(' + ')})` : item)
    .join(field === 'extraRequired' ? ' + ' : ' OR ') || 'None declared'
  return Object.entries(value).map(([field, name]) => `${field}: ${name}`).join(', ') || 'None declared'
}

export default function ProviderCatalogView(props: Props) {
  return <ProviderCatalogue key={JSON.stringify(props.candidate)} {...props} />
}

function ProviderCatalogue({ candidate, disabled, onResult }: Props) {
  const [snapshot, setSnapshot] = useState<ProviderCatalogSnapshot | null>(null)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [selection, setSelection] = useState('')
  const revision = useRef(0)
  const context = JSON.stringify(candidate)
  useEffect(() => () => { revision.current += 1 }, [])
  const current = snapshot && JSON.stringify(snapshot.installation) === context ? snapshot : null
  const providers = current?.catalog.providers ?? []
  const query = search.trim().toLowerCase()
  const filtered = providers.filter((item) => [item.id, item.display_name ?? '', ...item.aliases,
    item.credentials_key, item.wire ?? ''].some((value) => value.toLowerCase().includes(query)))
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const currentPage = Math.min(page, pages - 1)
  const selected = filtered.find((item) => item.id === selection) ?? filtered[0]
  const busy = disabled || loading || candidate === null || candidate.version !== '13.20.6'
  const load = async () => {
    if (!candidate || busy) return
    const requestId = ++revision.current
    setSnapshot(null)
    setLoading(true)
    setStatus('Reading the selected provider source snapshot')
    setPage(0)
    setSelection('')
    try {
      const response = await invoke<unknown>('discover_provider_catalog', { request: {
        runtime: candidate.runtime, node: candidate.node, package: candidate.package,
      } })
      if (requestId !== revision.current) return
      setSnapshot(parseProviderCatalog(response, candidate))
      setStatus('Verified declarative source snapshot loaded; no connection was tested.')
      onResult?.('finished')
    } catch {
      if (requestId === revision.current) {
        setStatus('Provider catalogue could not be loaded. Inspect a trusted 13.20.6 installation and retry.')
        onResult?.('failed')
      }
    } finally {
      if (requestId === revision.current) setLoading(false)
    }
  }
  return <section className="provider-catalog" aria-label="Selected provider contracts">
    <h2>Selected installation provider catalogue</h2>
    <p>Declared provider contracts, not configured connections. Reading these sources does not import the SDK,
      execute the CLI, activate this installation or modify configuration.</p>
    {candidate ? <p>Source: {candidate.package} ({candidate.version}).</p>
      : <p>Inspect a trusted Node and package in Installation before loading its provider catalogue.</p>}
    {candidate && candidate.version !== '13.20.6' && <p>This catalogue is verified only for the observed NeuroLink 13.20.6 package snapshot.</p>}
    <button type="button" disabled={busy} onClick={() => void load()}>Load provider catalogue</button>
    {status && <p role="status">{status}</p>}
    {current && <>
      <label htmlFor="provider-catalog-search">Search provider contracts</label>
      <input id="provider-catalog-search" value={search} onChange={(event) => {
        setSearch(event.target.value); setPage(0)
      }} autoComplete="off" />
      {filtered.length === 0 ? <p>No provider contracts match this search.</p> : <>
        <table aria-label="Provider catalogue">
          <thead><tr><th scope="col">Provider</th><th scope="col">Protocol</th><th scope="col">Source type</th></tr></thead>
          <tbody>{filtered.slice(currentPage * 10, (currentPage + 1) * 10).map((item) =>
            <tr key={item.id}><th scope="row">{item.display_name ?? item.id}
              {item.display_name && item.display_name !== item.id && <><br />{item.id}</>}</th>
              <td>{item.wire ?? 'Not declared'}</td><td>{item.source_kind}</td></tr>)}</tbody>
        </table>
        <div className="provider-catalog-pagination">
          <button type="button" className="secondary" disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}>Previous providers</button>
          <span>Page {currentPage + 1} of {pages}; {filtered.length} matching contracts</span>
          <button type="button" className="secondary" disabled={currentPage + 1 >= pages}
            onClick={() => setPage(currentPage + 1)}>Next providers</button>
        </div>
        <label htmlFor="provider-catalog-selection">Inspect provider contract</label>
        <select id="provider-catalog-selection" value={selected?.id ?? ''} onChange={(event) => setSelection(event.target.value)}>
          {filtered.map((item) => <option key={item.id} value={item.id}>
            {item.display_name && item.display_name !== item.id ? `${item.display_name} (${item.id})` : item.id}
          </option>)}
        </select>
        {selected && <table aria-label="Provider contract details">
          <caption>Credential and environment names only; no credential values or authentication guarantees.</caption>
          <tbody>{[
            ['Identifier', selected.id], ['Aliases', selected.aliases.join(', ') || 'None declared'],
            ['Credential field', selected.credentials_key], ['Protocol', selected.wire ?? 'Not declared'],
            ['Local runtime declared', selected.local_runtime ? 'Yes' : 'No'],
            ['Inference kinds', selected.inference_kinds?.join(', ') || 'Not declared'],
            ['Credentials resolved externally', selected.credentials_resolved_externally ? 'Yes' : 'No'],
            ...Object.entries(selected.env_vars).map(([field, value]) => [`Environment: ${field}`, describeEnvironment(field, value)]),
            ...Object.entries(selected.notes).map(([field, value]) => [`Source note: ${field}`, value]),
          ].map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
        </table>}
      </>}
    </>}
  </section>
}
