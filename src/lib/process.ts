import { invoke } from '@tauri-apps/api/core'

export interface ProcessResult {
  cancelled: boolean
  exitCode: number | null
  error: string | null
}

interface ProcessRequest {
  executable: string | null
  args: string[]
  cwd: string | null
  distro: string | null
}

export function runCli(sessionId: string, request: ProcessRequest): Promise<ProcessResult> {
  return invoke<ProcessResult>('run_cli', { sessionId, request })
}

export async function sendProcessInput(
  sessionId: string,
  input: string,
  setInput: (update: (current: string) => string) => void,
): Promise<void> {
  await invoke('send_cli_input', { sessionId, input })
  setInput((current) => current === input ? '' : current)
}

export function processOutcome(result: ProcessResult): 'finished' | 'failed' | 'cancelled' {
  return result.error ? 'failed' : result.cancelled ? 'cancelled' : result.exitCode === 0 ? 'finished' : 'failed'
}

export function createProcessGate() {
  let running = false
  return {
    tryStart() {
      if (running) return false
      running = true
      return true
    },
    finish() { running = false },
  }
}

export async function cancelWhenReady(sessionId: string, signal: AbortSignal): Promise<boolean> {
  while (!signal.aborted) {
    if (await invoke<boolean>('cancel_cli', { sessionId })) return true
    if (signal.aborted) break
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, 50)
      signal.addEventListener('abort', done, { once: true })
      if (signal.aborted) done()
    })
  }
  return false
}
