import { useEffect, useRef, useState } from 'react'
import type { ExecutionContext } from './lib/installation'
import { inspectAccountStore, type AccountStoreSnapshot } from './lib/account-store'
import { ACCOUNT_CHANGES_UNAVAILABLE } from './lib/accounts'

interface Props {
  context: ExecutionContext
  source: string
  disabled: boolean
  onResult?: (result: 'found' | 'missing' | 'failed') => void
}

const encodingNames = {
  'plain-json': 'Plain JSON',
  'utf8-obfuscation': 'UTF-8 obfuscation',
  'legacy-obfuscation': 'Legacy obfuscation (Latin-1)',
}

export default function AccountStoreView(props: Props) {
  return <AccountStore key={JSON.stringify(props.context)} {...props} />
}

function AccountStore({ context, source, disabled, onResult }: Props) {
  const [file, setFile] = useState('')
  const [snapshot, setSnapshot] = useState<AccountStoreSnapshot | null>(null)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const revision = useRef(0)
  useEffect(() => () => { revision.current += 1 }, [])
  const supported = context.mode === 'selected' && context.installation?.name === '@juspay/neurolink' &&
    context.installation.version === '13.20.6'
  const busy = disabled || loading || !supported
  const rows = snapshot?.status === 'found' ? snapshot.rows : []
  const filtered = rows.filter((row) => row.key.toLowerCase().includes(search.trim().toLowerCase()))
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const currentPage = Math.min(page, pages - 1)

  const read = async () => {
    if (busy) return
    const requestId = ++revision.current
    setSnapshot(null)
    setLoading(true)
    setStatus('Reading stored account metadata...')
    setPage(0)
    try {
      const response = await inspectAccountStore(context, file === '' ? null : file)
      if (requestId !== revision.current) return
      setSnapshot(response)
      setStatus(response.status === 'missing'
        ? 'Account store is missing. No file or directory was created.'
        : `${response.rows.length} stored account entries read. Authentication was not tested.`)
      onResult?.(response.status)
    } catch {
      if (requestId !== revision.current) return
      setStatus('Account-store inspection failed. Check the selected installation, file and permissions; the file was not repaired.')
      onResult?.('failed')
    } finally {
      if (requestId === revision.current) setLoading(false)
    }
  }

  return <section className="account-store" aria-label="Read-only account store">
    <h2>Stored NeuroLink accounts</h2>
    <p className="account-store-source">Installation: {source}.</p>
    <p>Read stored metadata without importing NeuroLink, refreshing tokens or modifying files.
      Token presence and stored flags do not establish connection, authentication or proxy-pool status.</p>
    {!supported && <p>Select and activate a trusted NeuroLink 13.20.6 installation before reading its account store.</p>}
    <form onSubmit={(event) => { event.preventDefault(); void read() }}>
      <fieldset disabled={busy}>
        <label htmlFor="account-store-file">Token-store file (optional)</label>
        <input id="account-store-file" value={file} maxLength={8192} autoComplete="off"
          aria-describedby="account-store-path-help" onChange={(event) => {
            revision.current += 1
            setFile(event.target.value)
            setSnapshot(null)
            setStatus('')
            setLoading(false)
            setPage(0)
          }} />
        <p id="account-store-path-help">Leave blank for the selected Node runtime's home/.neurolink/tokens.json,
          or enter an absolute path in that runtime. Obfuscation is not encryption.</p>
        <button type="submit" disabled={busy}>Read account store</button>
      </fieldset>
    </form>
    {status && <p role="status">{status}</p>}
    {snapshot && <p className="account-store-source">File: {snapshot.path}</p>}
    {snapshot?.status === 'found' && <>
      <p>Schema: {snapshot.schemaVersion}. Encoding: {encodingNames[snapshot.encoding]}.</p>
      {snapshot.encoding === 'legacy-obfuscation' && <p>Legacy storage can lose non-Latin-1 characters.
        Original Unicode identities cannot be recovered or certified from these bytes.</p>}
      {rows.length === 0 ? <p>The existing store contains no account entries.</p> : <>
        <label htmlFor="account-store-search">Search stored account keys</label>
        <input id="account-store-search" value={search} autoComplete="off" onChange={(event) => {
          setSearch(event.target.value); setPage(0)
        }} />
        {filtered.length === 0 ? <p>No stored account keys match this search.</p> : <>
          <table aria-label="Stored account metadata">
            <thead><tr><th scope="col">Stored key</th><th scope="col">Access-token field</th>
              <th scope="col">Stored disabled flag</th><th scope="col">Stored expiry (epoch ms)</th></tr></thead>
            <tbody>{filtered.slice(currentPage * 10, (currentPage + 1) * 10).map((row) =>
              <tr key={row.key}><th scope="row">{row.key}</th>
                <td>{row.hasAccessToken ? 'Present' : 'Absent'}</td>
                <td>{row.disabled === null ? 'Not reported' : row.disabled ? 'Yes' : 'No'}</td>
                <td>{row.expiresAt === null ? 'Not reported' : String(row.expiresAt)}</td></tr>)}</tbody>
          </table>
          <div className="account-store-pagination">
            <button type="button" className="secondary" disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}>Previous accounts</button>
            <span>Page {currentPage + 1} of {pages}; {filtered.length} matching entries</span>
            <button type="button" className="secondary" disabled={currentPage + 1 >= pages}
              onClick={() => setPage(currentPage + 1)}>Next accounts</button>
          </div>
        </>}
      </>}
    </>}
    <p id="account-write-limitation">{ACCOUNT_CHANGES_UNAVAILABLE}</p>
    <div className="execution-actions" aria-describedby="account-write-limitation">
      <button type="button" className="secondary" disabled onClick={() => setStatus(ACCOUNT_CHANGES_UNAVAILABLE)}>Enable</button>
      <button type="button" className="secondary" disabled onClick={() => setStatus(ACCOUNT_CHANGES_UNAVAILABLE)}>Disable</button>
      <button type="button" className="danger" disabled onClick={() => setStatus(ACCOUNT_CHANGES_UNAVAILABLE)}>Remove</button>
      <button type="button" className="secondary" disabled onClick={() => setStatus(ACCOUNT_CHANGES_UNAVAILABLE)}>Import existing Codex login (unavailable)</button>
    </div>
    <p>The separate advanced runner can still modify accounts and does not protect against concurrent external writers.</p>
  </section>
}
