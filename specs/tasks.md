# NeuroLink GUI refactoring tasks

Prior claims that the local inventory configures NeuroLink are superseded.
Complete each item only with observable verification evidence.

## Bounded merge governance on `9e1ad0f`

### Synthetic Git profile follow-up

- [x] Specify and reproduce external global hook and template contamination.
- [x] Isolate synthetic repositories and their descendants without bypassing
      the project hook or caller signing; keep local synthetic hooks active.
- [x] Verify success and failure sentinel fingerprints; targeted Git tests
      pass with protected fingerprints on the coordinated baseline.
- [ ] Sign a new patch-version commit on this branch; preserve other worktrees.

- [x] Resume the requested base and preserve recovery and shared metadata.
- [x] Specify candidate acceptance and prove the contaminated-environment RED.
- [x] Clear all inherited `GIT_*`; prove real-hook and environment isolation.
- [x] Run governance, application, SBOM, build, Rust and package checks;
      release metadata gate remains separate and correctly fails unreleased.
- [ ] Verify `0.1.4` staged versions, active hooks and coherent signed commit.
- [ ] Verify full signed candidate and protected fingerprints after each phase.

Parallel work is not imported; the owner will reconcile integration versions.
Neither absent `dev` nor `master` is created or substituted.

- [x] Isolate Git test subprocesses from inherited repository and index
      variables; prove a synthetic hook environment cannot change a separate
      repository's configuration or index, then record the agent safety rule.
- [ ] Enforce synchronized numeric application versions in staged commits:
      increment z by one every commit, permit a y increment for a major
      implementation, and require explicit owner authorization for x changes.
      Test mismatches, unchanged versions, invalid increments and index vs
      working-tree behavior; record merge and remote-hook limitations.
- [x] Desktop-shell bounded removal: specify and test non-destructive removal
      of local inventory UI, then retain only discovered resources and
      explicitly report unavailable key and connection inventories.
- [x] Disable configuration saving in the form for Linux as well as Windows
      and WSL; test the Linux concurrency explanation with synthetic data.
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
