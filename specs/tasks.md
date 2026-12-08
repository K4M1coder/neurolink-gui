# NeuroLink GUI refactoring tasks

- [ ] Verify project MCP filename discovery using isolated native and WSL
      fixtures against the exact staged tree, without executing declarations.

- [ ] Port and verify the prepared handoff-preservation fix in the integration
      checkout, retaining nested metadata and synthetic Git isolation; sign
      and validate its committed candidate when the signatory is available.

Prior claims that the local inventory configures NeuroLink are superseded.
Complete each item only with observable verification evidence.

- [ ] Revalidate configuration, provider, proxy/server and client-adapter
      contracts against the selected NeuroLink version (local package 13.20.6).
- [ ] Deliver command-free structured configuration and provider forms with
      safe persistence and read-back; disabled save controls do not close this task.
- [ ] Deliver owned-instance start, stop and restart with readiness checks,
      confirmed termination and synthetic unrelated-process isolation tests.
- [ ] Deliver verified harness connection previews, confirmation and restore,
      without modifying pre-existing client configuration during tests.
- [ ] Show effective configuration provenance and precedence; explicitly mark
      unknown values and verify secret masking and export behavior.
- [x] Verify NeuroLink 13.20.6 dotenv and proxy contracts in synthetic
      isolated processes without provider network access.
- [x] Add failing create-only, collision, permission, import and form tests.
- [x] Implement a masked OpenAI form and safe, new-file-only creation.
- [x] Verify fresh-process readback, failure handling and mock UI rendering.
- [x] Isolate Git test subprocesses from inherited repository and index
      variables; prove a synthetic hook environment cannot change a separate
      repository's configuration or index, then record the agent safety rule.
- [x] Compare protected config and index after a failing synthetic subprocess;
      test deliberate synthetic differences and preserve their diagnostic files.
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
- [x] Expose individual environment probe failures as unknown rather than
      absence, and decode WSL distribution names; test synthetic errors and
      secret-safe messages.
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
- [x] Add a debug-only native test profile with isolated process/storage inputs;
      verify fixtures before requesting permission for real UI actions.
- [ ] Review correctness, security and UX; resolve blocking findings.
- [ ] Run tests, lint, builds, package and smoke tests; update documentation,
      changelog and handoff; create domain-focused commits.

## Bounded merge governance

- [x] Specify and reproduce external global hook and template contamination.
- [x] Isolate synthetic repositories and their descendants without bypassing
      the project hook or caller signing; keep local synthetic hooks active.
- [x] Verify success and failure sentinel fingerprints on the coordinated
      baseline; source commit `3efd324` used the normal hook at version `0.1.5`.
- [x] Preserve recovery and shared metadata; the manager's concurrent
      `e39c886` commit explains the earlier main-index change.
- [x] Reconcile integration versions and verify the final committed candidate.
- [ ] Verify Linux CI and authorized server protections.

The unreleased metadata gate remains separate and must not be bypassed.
Neither absent `dev` nor `master` is created or substituted.
