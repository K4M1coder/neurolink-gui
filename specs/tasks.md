# NeuroLink GUI refactoring tasks

Prior claims that the local inventory configures NeuroLink are superseded.
Complete each item only with observable verification evidence.

- [ ] Enforce synchronized numeric application versions in staged commits:
      increment z by one every commit, permit a y increment for a major
      implementation, and require explicit owner authorization for x changes.
      Test mismatches, unchanged versions, invalid increments and index vs
      working-tree behavior; record merge and remote-hook limitations.
- [ ] Establish a capability and source-of-truth matrix for the installed CLI,
      resource types, runtime and configuration formats.
- [ ] Add failing process tests and repair discovery, streaming, status,
      cancellation and Windows/WSL executable selection.
- [ ] Test and secure configuration paths, conflicts, backups and secrets.
      Native Linux saves are blocked as well as Windows and WSL until a
      safe external-writer strategy is verified.
- [ ] Implement verified NeuroLink-backed resource adapters and preserve the
      old local inventory separately.
- [ ] Build accessible, capability-aware lists and forms for real resources.
- [ ] Implement safe structured activity logs and exports.
- [ ] Generate and verify SBOM artifacts for every supported application
      build, including packaged builds and CI.
- [ ] Verify the integrated GUI against isolated NeuroLink and fake CLI data.
- [ ] Review correctness, security and UX; resolve blocking findings.
- [ ] Run tests, lint, builds, package and smoke tests; update documentation,
      changelog and handoff; create domain-focused commits.
