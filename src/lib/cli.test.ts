import { describe, expect, it } from 'vitest'
import { buildCliInvocation, parseTopLevelCommands, redactPreview, splitArgumentText } from './cli'

describe('CLI argument parsing', () => {
  it('preserves quoted prompts and repeatable options', () => {
    expect(splitArgumentText('"Write release notes" --file ./a.md --file ./b.md'))
      .toEqual(['Write release notes', '--file', './a.md', '--file', './b.md'])
  })

  it('builds a shell-free command invocation', () => {
    expect(buildCliInvocation('generate', '"Hello world" --format json', '/tmp', 'Ubuntu'))
      .toEqual({
        command: 'generate',
        args: ['Hello world', '--format', 'json'],
        cwd: '/tmp',
        distro: 'Ubuntu',
      })
  })

  it('preserves Windows paths in arguments', () => {
    expect(splitArgumentText('--file C:\\Users\\name\\image.png'))
      .toEqual(['--file', 'C:\\Users\\name\\image.png'])
  })

  it('redacts API keys and secret assignments', () => {
    const result = redactPreview('OPENAI_API_KEY=sk-abcdefghijk --password secret Bearer abc123def')
    expect(result).not.toContain('sk-abcdefghijk')
    expect(result).not.toContain('Bearer abc123def')
  })

  it('parses commands from authoritative top-level help', () => {
    const help = [
      'Usage: neurolink [command]',
      '',
      'Commands:',
      '  generate  Generate a response',
      '  stream    Stream a response',
      '  models    List models',
      '',
      'Options:',
      '  --help',
    ].join('\n')

    expect(parseTopLevelCommands(help)).toEqual(['generate', 'stream', 'models'])
  })

  it('parses the installed CLI help with neurolink-prefixed commands', () => {
    const help = 'Commands:\n  neurolink generate [input]  Generate content\n  neurolink models <command>  Manage models\n\nOptions:\n  --help'
    expect(parseTopLevelCommands(help)).toEqual(['generate', 'models'])
  })
})
