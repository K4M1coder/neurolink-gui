export interface CliInvocation {
  command: string
  args: string[]
  cwd?: string
  distro?: string
}

export function stripCliColors(text: string): string {
  return text.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')
}

export function splitArgumentText(value: string): string[] {
  const args: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null

  for (const character of value.trim()) {
    if (quote) {
      if (character === quote) {
        quote = null
      } else {
        current += character
      }
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (/\s/.test(character)) {
      if (current) {
        args.push(current)
        current = ''
      }
      continue
    }
    current += character
  }

  if (current) args.push(current)
  return args
}

export function buildCliInvocation(
  command: string,
  argumentText: string,
  cwd?: string,
  distro?: string,
): CliInvocation {
  const args = splitArgumentText(argumentText)
  return { command, args, cwd, distro }
}

export function redactPreview(text: string): string {
  return text
    .replace(/(api[_-]?key|access[_-]?token|password|secret)\s*[=:]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{12,})\b/g, '[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+\b/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED]')
}

export function parseTopLevelCommands(helpText: string): string[] {
  const commands = new Set<string>()
  let inCommandsSection = false

  for (const line of helpText.split(/\r?\n/)) {
    const heading = line.trim().toLowerCase()
    if (/^(commands?|subcommands?):?/.test(heading)) {
      inCommandsSection = true
      continue
    }
    if (inCommandsSection && /^[A-Z][^:]*:$/.test(line.trim())) {
      break
    }

    if (!inCommandsSection) continue
    const match = line.match(/^\s{2,}(?:neurolink\s+)?([a-z][a-z0-9-]*)(?:\s{2,}|\s+(?:<|\[)|$)/)
    if (match) commands.add(match[1])
  }

  return [...commands]
}
