import type { ResolvedModel } from './lib/models'

export default function ModelDetailsTable({ model, label }: { model: ResolvedModel; label: string }) {
  const fields: Array<[string, string]> = [
    ['Identifier', model.id], ['Name', model.name], ['Provider', model.provider],
    ['Description', model.description], ['Category', model.category],
    ['Capabilities', model.capabilities.join(', ') || 'None declared'],
    ['Listed input rate', model.pricing.input], ['Listed output rate', model.pricing.output],
    ['Speed', model.performance.speed], ['Quality', model.performance.quality],
    ['Accuracy', model.performance.accuracy ?? 'Not returned'],
    ['Context limit', model.contextSize], ['Output limit', model.maxOutput],
    ['Aliases', model.aliases.join(', ') || 'None declared'],
    ['Release date', model.releaseDate ?? 'Not returned'],
  ]
  return <table aria-label={label}>
    <thead><tr><th scope="col">Property</th><th scope="col">SDK value</th></tr></thead>
    <tbody>{fields.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody>
  </table>
}
