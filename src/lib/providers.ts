export interface DiscoveredProvider {
  id: string
  name: string
}

export function parseProviderList(output: string): DiscoveredProvider[] {
  const text = output.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')
  if (!text.includes('NeuroLink Supported AI Providers')) {
    throw new Error('Unrecognized provider list from NeuroLink')
  }

  const providers: DiscoveredProvider[] = []
  let heading: string | null = null
  for (const line of text.split(/\r?\n/)) {
    if (line.includes('Quick Start Recommendations:')) break
    const setup = line.match(/^\s*│\s*Setup:\s*neurolink setup --provider ([a-z0-9-]+)\s*│\s*$/)
    if (setup) {
      if (!heading || providers.some((provider) => provider.id === setup[1])) {
        throw new Error('Unrecognized provider list from NeuroLink')
      }
      providers.push({ id: setup[1], name: heading })
      heading = null
      continue
    }
    if (/^\s*│\s*Setup:/.test(line)) {
      throw new Error('Unrecognized provider list from NeuroLink')
    }

    const label = line.match(/^\s*│\s*([^│]+?)\s*│\s*$/)
    if (label && !label[1].includes(':')) {
      heading = label[1].replace(/^[^\p{L}\p{N}]+/u, '').trim()
    }
  }
  if (providers.length === 0 && !text.includes('Quick Start Recommendations:')) {
    throw new Error('Unrecognized provider list from NeuroLink')
  }
  return providers
}
