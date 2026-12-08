import type { ModelStatistics } from './lib/model-statistics'

export default function ModelStatisticsView({ statistics }: { statistics: ModelStatistics }) {
  const breakdowns: Array<[string, string, Record<string, number>]> = [
    ['By provider', 'Model registry provider counts', statistics.byProvider],
    ['By category', 'Model registry category counts', statistics.byCategory],
    ['By capability', 'Model registry capability counts', statistics.capabilities],
  ]
  return (
    <section className="model-statistics">
      <h2>Model registry statistics</h2>
      <p>NeuroLink registry figures, not connected-provider status, live prices or billed usage.</p>
      <table aria-label="Model registry totals">
        <caption>Registry totals</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">Count</th></tr></thead>
        <tbody>
          <tr><th scope="row">Registered models</th><td>{statistics.total}</td></tr>
          <tr><th scope="row">Providers</th><td>{statistics.providers}</td></tr>
          <tr><th scope="row">Deprecated models</th><td>{statistics.deprecated}</td></tr>
          <tr><th scope="row">Models with zero listed input rate</th><td>{statistics.pricing.free}</td></tr>
        </tbody>
      </table>
      {breakdowns.map(([title, label, counts]) => (
        <table key={label} aria-label={label}>
          <caption>{title}</caption>
          <thead><tr><th scope="col">Name</th><th scope="col">Models</th></tr></thead>
          <tbody>{Object.keys(counts).length ? Object.entries(counts).map(([name, count]) => (
            <tr key={name}><th scope="row">{name}</th><td>{count}</td></tr>
          )) : <tr><td colSpan={2}>No entries returned.</td></tr>}</tbody>
        </table>
      ))}
      <table aria-label="Model registry pricing">
        <caption>Listed input + output rates (USD per 1K tokens)</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">Rate</th></tr></thead>
        <tbody>{(['average', 'min', 'max'] as const).map((key) => (
          <tr key={key}><th scope="row">{{ average: 'Average', min: 'Minimum', max: 'Maximum' }[key]}</th>
            <td>{statistics.pricing[key] === null ? 'Unavailable' : `$${statistics.pricing[key]}`}</td></tr>
        ))}</tbody>
      </table>
    </section>
  )
}
