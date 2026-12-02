import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { cancelWhenReady, createProcessGate, processOutcome, runCli, sendProcessInput } from './process'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const request = { executable: null, args: ['auth', 'status'], cwd: null, distro: null }

describe('interactive input', () => {
  it('preserves new text typed while the first write is pending', async () => {
    let complete: (value: boolean) => void = () => {}
    vi.mocked(invoke).mockReset()
    vi.mocked(invoke).mockReturnValue(new Promise<boolean>((resolve) => { complete = resolve }))
    let text = 'first'
    const pending = sendProcessInput('session', text, (update) => { text = update(text) })
    text = 'second'
    complete(true)
    await pending
    expect(text).toBe('second')
    expect(invoke).toHaveBeenCalledWith('send_cli_input', { sessionId: 'session', input: 'first' })
  })

  it('clears the sent value only after success and preserves it on failure', async () => {
    let text = 'first'
    vi.mocked(invoke).mockReset()
    vi.mocked(invoke).mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('synthetic input error'))
    await sendProcessInput('session', text, (update) => { text = update(text) })
    expect(text).toBe('')
    text = 'second'
    await expect(sendProcessInput('session', text, (update) => { text = update(text) })).rejects.toThrow('synthetic input error')
    expect(text).toBe('second')
  })
})

describe('CLI completion response', () => {
  beforeEach(() => { vi.mocked(invoke).mockReset() })

  it('uses the command response without waiting for a finished event', async () => {
    const result = { cancelled: false, exitCode: 0, error: null }
    vi.mocked(invoke).mockResolvedValue(result)
    await expect(runCli('synthetic-id', request)).resolves.toEqual(result)
    expect(invoke).toHaveBeenCalledWith('run_cli', { sessionId: 'synthetic-id', request })
    expect(processOutcome(result)).toBe('finished')
  })

  describe('visible process ownership', () => {
    it('rejects overlapping starts until the current invocation finishes', () => {
      const gate = createProcessGate()
      expect(gate.tryStart()).toBe(true)
      expect(gate.tryStart()).toBe(false)
      gate.finish()
      expect(gate.tryStart()).toBe(true)
    })

    it('retries an early cancellation until the process is registered', async () => {
      vi.useFakeTimers()
      try {
        vi.mocked(invoke).mockReset()
        vi.mocked(invoke).mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValueOnce(true)
        const request = cancelWhenReady('synthetic-id', new AbortController().signal)
        await vi.advanceTimersByTimeAsync(200)
        await expect(request).resolves.toBe(true)
        expect(invoke).toHaveBeenCalledTimes(3)
        expect(invoke).toHaveBeenCalledWith('cancel_cli', { sessionId: 'synthetic-id' })
      } finally {
        vi.useRealTimers()
      }
    })

    it('stops retrying when the invocation completes', async () => {
      vi.useFakeTimers()
      try {
        vi.mocked(invoke).mockReset()
        vi.mocked(invoke).mockResolvedValue(false)
        const controller = new AbortController()
        const request = cancelWhenReady('synthetic-id', controller.signal)
        await vi.advanceTimersByTimeAsync(0)
        controller.abort()
        await expect(request).resolves.toBe(false)
        await vi.advanceTimersByTimeAsync(500)
        expect(invoke).toHaveBeenCalledTimes(1)
      } finally {
        vi.useRealTimers()
      }
    })

    it('reports a cancellation failure rather than retrying silently', async () => {
      vi.mocked(invoke).mockReset()
      vi.mocked(invoke).mockRejectedValue(new Error('synthetic cancellation error'))
      await expect(cancelWhenReady('synthetic-id', new AbortController().signal)).rejects.toThrow('synthetic cancellation error')
    })
  })

  it.each([
    [{ cancelled: true, exitCode: 1, error: null }, 'cancelled'],
    [{ cancelled: false, exitCode: 7, error: null }, 'failed'],
    [{ cancelled: false, exitCode: null, error: null }, 'failed'],
    [{ cancelled: false, exitCode: 0, error: 'synthetic stream error' }, 'failed'],
    [{ cancelled: true, exitCode: 1, error: 'synthetic stream error' }, 'failed'],
  ] as const)('classifies %o as %s', (result, expected) => {
    expect(processOutcome(result)).toBe(expected)
  })

  it('propagates command rejection instead of waiting indefinitely', async () => {
    vi.mocked(invoke).mockRejectedValue(new Error('synthetic start failure'))
    await expect(runCli('synthetic-id', request)).rejects.toThrow('synthetic start failure')
  })
})
