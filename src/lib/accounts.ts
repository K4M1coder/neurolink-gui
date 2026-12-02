export interface DiscoveredAccount {
  key: string
  provider: string
  label: string
  status: string
}

export function codexImportArguments(label: string): string[] {
  if (!/^[a-zA-Z0-9._@+-]{1,200}$/.test(label)) {
    throw new Error('Use 1-200 letters, digits, dots, underscores, @, + or hyphens for the label')
  }
  return ['auth', 'login', 'codex', `--label=${label}`]
}

function validateAccountIdentity(account: DiscoveredAccount): void {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(account.provider) ||
      !/^[a-zA-Z0-9._:@+-]+$/.test(account.key) ||
      (account.key !== account.provider && !account.key.startsWith(`${account.provider}:`)) ||
      account.key === `${account.provider}:`) {
    throw new Error('Account identity is unsupported for a safe action; use the NeuroLink CLI directly')
  }
}

export function accountRemovalArguments(account: DiscoveredAccount): string[] {
  validateAccountIdentity(account)
  return account.key === account.provider
    ? ['auth', 'remove', account.provider]
    : ['auth', 'remove', account.provider, `--account=${account.key}`]
}

export function accountPoolArguments(account: DiscoveredAccount, action: 'enable' | 'disable'): string[] {
  validateAccountIdentity(account)
  return ['auth', action, account.key]
}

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
