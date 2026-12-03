const disclosures = [
  {
    label: "Environment",
    text: "TETHERLINE's demonstration uses a local LiteSVM environment with real program binaries and initialized fixture state.",
  },
  {
    label: "Execution",
    text: "It does not execute live trades on a production Phoenix market. Committed orders change local LiteSVM account state only.",
  },
  {
    label: "Artifacts",
    text: "Phoenix Eternal, Ember and Hawkeye are loaded from local mainnet-cached artifacts. They are not canonical Devnet deployments.",
  },
  {
    label: "Devnet",
    text: "TETHERLINE's Devnet deployment does not imply that the Phoenix venue is available on Devnet.",
  },
  {
    label: "Audit",
    text: "No independent security audit has been performed. A matching artifact hash proves local file integrity only.",
  },
];

export function EnvironmentDisclosure() {
  return (
    <section className="panel" aria-labelledby="disclosure-heading">
      <div className="panel-header">
        <h2 id="disclosure-heading" className="panel-title">
          Environment disclosure
        </h2>
        <span className="marker text-warning">NOT LIVE TRADING</span>
      </div>
      <ol className="divide-y divide-line">
        {disclosures.map((item, index) => (
          <li key={item.label} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[28px_100px_1fr] sm:gap-3">
            <span className="mono text-[10px] text-faint">0{index + 1}</span>
            <span className="text-[10.5px] font-medium text-ink">{item.label}</span>
            <span className="text-[11px] leading-5 text-muted">{item.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
