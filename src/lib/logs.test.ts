import { describe, expect, it, vi } from 'vitest'
import { clearActivityLogs, safeLogExport, processLogMessage } from './logs'
import { processOutcome } from './process'
import type { ActivityLog } from './domain'

describe('safe process logging', () => {
  it('uses only fixed messages for starts and each outcome', () => {
    const secretError = 'orchid canoe atlas'
    const result = { cancelled: false, exitCode: 0, error: secretError }
    expect(processLogMessage('running')).toBe('Process started')
    expect(processLogMessage('finished')).toBe('Process completed')
    expect(processLogMessage('failed')).toBe('Process failed')
    expect(processLogMessage('cancelled')).toBe('Process cancelled')
    expect(processLogMessage(processOutcome(result))).toBe('Process failed')
    expect(processLogMessage(processOutcome(result))).not.toContain(secretError)
  })
})

describe('safe log export', () => {
  it('removes unrecognizable historical secrets and preserves failure status without modifying history', () => {
    const log: ActivityLog = {
      id: 'legacy-id',
      timestamp: '2026-12-03T00:00:00.000Z',
      runtime: 'windows',
      category: 'process',
      status: 'failed',
      message: 'orchid canoe atlas',
      exitCode: 7,
    }
    const exported = safeLogExport([log])
    expect(JSON.stringify(exported)).not.toContain('orchid canoe atlas')
    expect(exported[0]).toMatchObject({ status: 'failed', message: 'Operation failed', exitCode: 7 })
    expect(log.message).toBe('orchid canoe atlas')
  })

  describe('clearing activity logs', () => {
    it('requires explicit confirmation mentioning current and old logs', () => {
      const storage = { removeItem: vi.fn() }
      const confirm = vi.fn(() => false)
      expect(clearActivityLogs(storage, confirm)).toBe(false)
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/current.*(?:old|legacy)/i))
      expect(storage.removeItem).not.toHaveBeenCalled()
    })

    it('removes only the two log keys after confirmation', () => {
      const data = new Map([
        ['neurolink.activity-log.v1', 'legacy'],
        ['neurolink.activity-log.v2', 'current'],
        ['neurolink.inventory.v1', 'keep'],
        ['unrelated', 'keep'],
      ])
      const storage = { removeItem: vi.fn((key: string) => { data.delete(key) }) }
      expect(clearActivityLogs(storage, () => true)).toBe(true)
      expect([...data.entries()]).toEqual([['neurolink.inventory.v1', 'keep'], ['unrelated', 'keep']])
    })

    it('propagates storage failures and does not pretend the clear succeeded', () => {
      const storage = { removeItem: vi.fn(() => { throw new Error('synthetic storage failure') }) }
      expect(() => clearActivityLogs(storage, () => true)).toThrow('synthetic storage failure')
      expect(storage.removeItem).toHaveBeenCalledTimes(1)
    })

    it('propagates a partial failure if the current logs cannot be removed', () => {
      const storage = { removeItem: vi.fn((key: string) => {
        if (key === 'neurolink.activity-log.v2') throw new Error('synthetic storage failure')
      }) }
      expect(() => clearActivityLogs(storage, () => true)).toThrow('synthetic storage failure')
      expect(storage.removeItem).toHaveBeenCalledTimes(2)
    })
  })

  it('does not export arbitrary legacy fields or unchecked metadata', () => {
    const log = {
      id: 'sensitive-id',
      timestamp: 'sensitive-timestamp',
      runtime: 'sensitive-runtime',
      category: 'sensitive-category',
      status: 'sensitive-status',
      message: 'sensitive-message',
      extra: 'sensitive-extra',
      exitCode: 'sensitive-code',
    }
    const serialized = JSON.stringify(safeLogExport([log]))
    expect(serialized).not.toContain('sensitive')
    expect(JSON.parse(serialized)[0]).toMatchObject({ status: 'unknown', message: 'Operation status unknown' })
  })
})
