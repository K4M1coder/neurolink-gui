export type ResourceStatus = 'active' | 'inactive' | 'unknown'

export interface AccountRecord {
  id: string
  name: string
  provider: string
  status: ResourceStatus
  role: string
}

export interface KeyReference {
  id: string
  name: string
  provider: string
  environmentVariable: string
  status: ResourceStatus
}

export interface ProviderRecord {
  id: string
  name: string
  status: ResourceStatus
  baseUrl: string
  authReference: string
}

export interface ConnectionRecord {
  id: string
  name: string
  provider: string
  endpoint: string
  status: ResourceStatus
}

export interface ModelRecord {
  id: string
  name: string
  provider: string
  alias: string
  enabled: boolean
}

export interface InventoryState {
  accounts: AccountRecord[]
  keys: KeyReference[]
  providers: ProviderRecord[]
  connections: ConnectionRecord[]
  models: ModelRecord[]
}

export interface ActivityLog {
  id: string
  timestamp: string
  runtime: 'windows' | 'linux' | 'wsl'
  category: 'process' | 'configuration' | 'installation' | 'system'
  status: 'running' | 'finished' | 'failed' | 'cancelled'
  message: string
  exitCode?: number
  durationMs?: number
}

export const INVENTORY_STORAGE_KEY = 'neurolink.inventory.v1'
export const LOG_STORAGE_KEY = 'neurolink.activity-log.v2'

export function defaultInventory(): InventoryState {
  return {
    accounts: [],
    keys: [],
    providers: [],
    connections: [],
    models: [],
  }
}

export function loadInventory(): InventoryState {
  try {
    const parsed = JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY) || 'null')
    return parsed && typeof parsed === 'object'
      ? { ...defaultInventory(), ...parsed }
      : defaultInventory()
  } catch {
    return defaultInventory()
  }
}

export function saveInventory(inventory: InventoryState): void {
  localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(inventory))
}

export function loadLogs(): ActivityLog[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOG_STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveLogs(logs: ActivityLog[]): void {
  localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(logs.slice(0, 500)))
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function upsertRecord<T extends { id: string }>(
  records: T[],
  item: T,
): T[] {
  return records.some((record) => record.id === item.id)
    ? records.map((record) => record.id === item.id ? item : record)
    : [...records, item]
}

export function removeRecord<T extends { id: string }>(
  records: T[],
  id: string,
): T[] {
  return records.filter((record) => record.id !== id)
}
