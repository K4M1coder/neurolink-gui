export interface DiscoveredAccount {
  key: string
  provider: string
  label: string
  status: string
}

export const ACCOUNT_CHANGES_UNAVAILABLE = 'Account changes are unavailable: NeuroLink 13.20.6 tokenStore.js uses a best-effort lock and can continue without a lock after a timeout or error. Concurrent external writers can cause lost updates. This view reads stored metadata without using the SDK account-list reader, which can quarantine corrupt files.'

export function parseAccounts(text: string): DiscoveredAccount[] {
  const parsed: unknown = JSON.parse(text)
  if (!Array.isArray(parsed)) throw new Error('Unrecognized account list from NeuroLink')
  return parsed.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Unrecognized account entry')
    const account = value as Record<string, unknown>
    if (typeof account.key !== 'string' || typeof account.provider !== 'string' ||
        typeof account.tokenStatus !== 'string' ||
        (account.label !== undefined && account.label !== null && typeof account.label !== 'string')) {
      throw new Error('Unrecognized account entry')
    }
    return {
      key: account.key,
      provider: account.provider,
      label: typeof account.label === 'string' ? account.label : '',
      status: account.tokenStatus,
    }
  })
}
