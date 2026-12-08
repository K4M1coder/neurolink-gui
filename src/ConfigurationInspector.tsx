import { useMemo, useState } from 'react'
import { inspectConfigFile } from './lib/config-inspection'

export default function ConfigurationInspector({ path, content, source }: { path: string; content: string; source: 'file' | 'imported' | 'draft' }) {
  const inspection = useMemo(() => inspectConfigFile(path, content), [path, content])
  const [revealed, setRevealed] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [serverQuery, setServerQuery] = useState('')
  const [serverPage, setServerPage] = useState(0)
  const [selectedServer, setSelectedServer] = useState<string | null>(null)
  const [declarationPage, setDeclarationPage] = useState(0)
  if (inspection.status === 'failed') return <p role="alert">{inspection.message}</p>
  const fields = inspection.fields.filter((field) => `${field.path} ${field.type}`.toLowerCase().includes(query.toLowerCase()))
  const pages = Math.max(1, Math.ceil(fields.length / 100))
  const current = Math.min(page, pages - 1)
  const mcp = inspection.mcp
  const servers = mcp?.status === 'ready' ? mcp.servers : []
  const matchingServers = servers.filter((server) => [server.name, ...server.fields.map((field) => `${field.path} ${field.type}`)]
    .some((value) => value.toLowerCase().includes(serverQuery.toLowerCase())))
  const serverPages = Math.max(1, Math.ceil(matchingServers.length / 10))
  const currentServerPage = Math.min(serverPage, serverPages - 1)
  const selected = selectedServer === null ? undefined : servers.find((server) => server.name === selectedServer)
  const declarationPages = Math.max(1, Math.ceil((selected?.fields.length ?? 0) / 100))
  const currentDeclarationPage = Math.min(declarationPage, declarationPages - 1)
  return (
    <section className="config-inspector" aria-label="Configuration file settings">
      <h2>File settings</h2>
      <p className="config-source">{source === 'file' ? 'Source' : source === 'imported' ? 'Imported file' : 'Unsaved draft'}: {path}. These are {source === 'draft' ? 'draft' : 'file'} values, not effective runtime settings. Environment overrides, interpolation and defaults are not inferred.</p>
      <p>Dotenv comments and non-assignments are not settings; duplicate assignments use the last value. YAML aliases point to their first occurrence.</p>
      <div className="config-inspector-controls">
        <label htmlFor="config-field-search">Find a field</label>
        <input id="config-field-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="Field name or type" />
        <button type="button" className="secondary" onClick={() => {
          if (revealed || window.confirm('File values may contain credentials and other secrets. Reveal all values on screen?')) setRevealed(!revealed)
        }}>{revealed ? 'Hide values' : 'Reveal values'}</button>
      </div>
      <p role="status">{fields.length} matching fields. Values {revealed ? 'visible' : 'masked'}.</p>
      {mcp && <section className="mcp-declarations" aria-label="Declared MCP configuration">
        <h3>Declared MCP servers</h3>
        <p>These are file declarations, not SDK-validated, trusted, connected or running servers.
          No commands, URLs or environment references are evaluated. Server changes remain unavailable until safe configuration writes are supported.</p>
        {mcp.status === 'failed' ? <p role="alert">{mcp.message}</p> : <>
          <label htmlFor="mcp-server-search">Find a server declaration</label>
          <input id="mcp-server-search" value={serverQuery} onChange={(event) => {
            setServerQuery(event.target.value); setServerPage(0)
          }} placeholder="Server name, field name or type" />
          <p role="status">{matchingServers.length} matching server declarations.</p>
          {matchingServers.length ? <>
            <div className="config-field-table"><table aria-label="Declared MCP servers">
              <thead><tr><th scope="col">Server name</th><th scope="col">Structure</th><th scope="col">Details</th></tr></thead>
              <tbody>{matchingServers.slice(currentServerPage * 10, (currentServerPage + 1) * 10).map((server) => (
                <tr key={server.name}><th scope="row">{server.name || '(empty name)'}</th>
                  <td>{server.isObject ? 'Object declaration' : 'Not an object'}</td>
                  <td><button type="button" className="secondary" aria-label={`Inspect MCP server ${server.name || '(empty name)'}`}
                    onClick={() => { setSelectedServer(server.name); setDeclarationPage(0) }}>Inspect declaration</button></td></tr>
              ))}</tbody>
            </table></div>
            {serverPages > 1 && <div className="config-inspector-pagination">
              <button type="button" className="secondary" disabled={currentServerPage === 0} onClick={() => setServerPage(currentServerPage - 1)}>Previous servers</button>
              <span>Server page {currentServerPage + 1} of {serverPages}</span>
              <button type="button" className="secondary" disabled={currentServerPage === serverPages - 1} onClick={() => setServerPage(currentServerPage + 1)}>Next servers</button>
            </div>}
          </> : <p>{servers.length ? 'No matching server declarations.' : 'This file declares no MCP servers.'}</p>}
          {selected && <section className="mcp-declaration-details" aria-label="Selected MCP declaration">
            <h4>Fields declared by {selected.name || '(empty name)'}</h4>
            {!selected.isObject && <p role="alert">This entry is not an object. Its literal fields remain available for inspection.</p>}
            {selected.fields.length ? <>
              <div className="config-field-table"><table aria-label="MCP declaration fields">
                <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Value</th></tr></thead>
                <tbody>{selected.fields.slice(currentDeclarationPage * 100, (currentDeclarationPage + 1) * 100).map((field) => (
                  <tr key={field.path}><th scope="row">{field.path}</th><td>{field.type}</td><td>{revealed ? field.value : '[masked]'}</td></tr>
                ))}</tbody>
              </table></div>
              {declarationPages > 1 && <div className="config-inspector-pagination">
                <button type="button" className="secondary" disabled={currentDeclarationPage === 0} onClick={() => setDeclarationPage(currentDeclarationPage - 1)}>Previous declaration fields</button>
                <span>Declaration page {currentDeclarationPage + 1} of {declarationPages}</span>
                <button type="button" className="secondary" disabled={currentDeclarationPage === declarationPages - 1} onClick={() => setDeclarationPage(currentDeclarationPage + 1)}>Next declaration fields</button>
              </div>}
            </> : <p>This server declaration has no fields.</p>}
            <button type="button" className="secondary" onClick={() => setSelectedServer(null)}>Close declaration details</button>
          </section>}
        </>}
      </section>}
      {fields.length ? (
        <>
          <div className="config-field-table"><table aria-label="Configuration fields">
            <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Value</th></tr></thead>
            <tbody>{fields.slice(current * 100, (current + 1) * 100).map((field) => (
              <tr key={field.path}><th scope="row">{field.path}</th><td>{field.type}</td><td>{revealed ? field.value : '[masked]'}</td></tr>
            ))}</tbody>
          </table></div>
          {pages > 1 && <div className="config-inspector-pagination">
            <button type="button" className="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous fields</button>
            <span>Page {current + 1} of {pages}</span>
            <button type="button" className="secondary" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next fields</button>
          </div>}
        </>
      ) : <p>No matching settings.</p>}
    </section>
  )
}
