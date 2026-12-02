import { LOG_STORAGE_KEY, type ActivityLog } from './domain'

const LEGACY_LOG_STORAGE_KEY = 'neurolink.activity-log.v1'

export function clearActivityLogs(
  storage: Pick<Storage, 'removeItem'>,
  confirm: (message: string) => boolean,
): boolean {
  if (!confirm('Permanently clear all current and legacy (v1) activity logs? Other saved data will not be deleted.')) return false
  storage.removeItem(LEGACY_LOG_STORAGE_KEY)
  storage.removeItem(LOG_STORAGE_KEY)
  return true
}

const processMessages: Record<ActivityLog['status'], string> = {
  running: 'Process started',
  finished: 'Process completed',
  failed: 'Process failed',
  cancelled: 'Process cancelled',
}

export function processLogMessage(status: ActivityLog['status']): string {
  return processMessages[status]
}

export function safeLogExport(logs: readonly unknown[]) {
  return logs.map((log, index) => {
    const item: Record<string, unknown> = log && typeof log === 'object'
      ? Object.fromEntries(Object.entries(log))
      : {}
    const status = (['running', 'finished', 'failed', 'cancelled'] as const).find((value) => value === item.status) ?? 'unknown'
    const message = {
      running: 'Operation running',
      finished: 'Operation completed',
      failed: 'Operation failed',
      cancelled: 'Operation cancelled',
      unknown: 'Operation status unknown',
    }[status]
    return {
      id: `log-${index + 1}`,
      timestamp: typeof item.timestamp === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(item.timestamp)
        ? item.timestamp : null,
      runtime: (['windows', 'linux', 'wsl'] as const).find((value) => value === item.runtime) ?? 'unknown',
      category: (['process', 'configuration', 'installation', 'system'] as const).find((value) => value === item.category) ?? 'unknown',
      status,
      message,
      exitCode: typeof item.exitCode === 'number' && Number.isSafeInteger(item.exitCode) ? item.exitCode : null,
      durationMs: typeof item.durationMs === 'number' && Number.isSafeInteger(item.durationMs) && item.durationMs >= 0 ? item.durationMs : null,
    }
  })
}
