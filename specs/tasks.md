# NeuroLink GUI refactoring tasks

- [x] Verify project MCP filename discovery using isolated native and WSL
      fixtures against the exact staged tree, without executing declarations.
      The discovery-only tree was verified and committed as 7cdd2cf.

- [x] Verify the production asynchronous account-reader Rust/WSL boundary
      using existing Ubuntu-24.04 Node, an exclusive owned temporary package
      and explicit synthetic token files. Preserve runtime HOME for modern
      encoding, accept a genuine large legacy projection, distinguish missing
      and corrupt input privately, and prove bytes/entries/permissions unchanged.
      No SDK entry, actual token store, installation or GUI submission.
      Opt-in native test passes with modern HOME-keyed data, a genuine
      legacy response over 9 MiB, missing/private corrupt outcomes and
      unchanged snapshots; exclusive fixture removed after success.
      Full normal Rust suite: 73 pass, six explicitly ignored.
      Packaged frontend IPC and interactive checks remain separate.

- [x] Write red parser/App cases for declared JSON MCP servers, exact names,
      masked details, malformed/empty maps, paging/search and source reset.
- [x] Implement declaration projection and Configuration table using existing
      parsing/reveal/provenance helpers; no SDK execution or file changes.
      Four real parser/App reds now pass in 54 focused regressions. A fifth
      native red preceded adding the canonical file to project discovery;
      native focused test and production Python script in isolated WSL pass.
- [x] Verify focused/full regressions, permitted rendered component checks
      and normal packages/SBOMs. Keep runtime MCP/native/signing gates open.
      131 frontend/34 Git-safety Node/73 Rust+five ignored, lint/types/build,
      standalone Cua component at actual800x600 and normal installers/SBOMs
      pass. Component-only evidence is not full native/runtime certification.

- [x] Implement/test pure bounded schema-2.0 token-store snapshot native source
      after missing-handler/helper reds, reusing canonical verification and
      preserving runtime home; no SDK import/CLI/quarantine/live credentials.
- [x] Prepare strict metadata-only snapshot parser and dedicated account table
      contracts independently; mount only after accepted native source port.
- [x] Replace unsafe SDK account listing and verify source privacy/missing/
      limits/stale/source/encoding/context behavior; retain forced mutation
      refusal. No authentication/native/platform certification is claimed.
- [x] Rebuild/verify normal account-reader frontend, MSI/NSIS and CycloneDX
      inventories after full source checks.
- [x] Verify the Node account-reader on installed Ubuntu-24.04 with synthetic
      files: 21 pass including owned POSIX FIFO/permission checks; Windows
      rerun 18 pass/three explicit skips. No SDK or native WSL IPC certification.
- [ ] Verify permitted rendered/native account behavior. Keep mutation,
      signer, Linux/live WSL and native/form consent gates explicit.

- [x] Add basic text generation contract tests for named fields, literal
      option-looking prompts, numeric/input limits and private JSON failures.
- [x] Implement the dedicated selected-installation text form, shared owned
      session output validation and confirmation/cancellation/navigation.
- [x] Verify focused/full source, rendered widths and normal packages/SBOMs;
      record partial generation coverage, not media/stream/native certification.
- [ ] Clean the original built-in browser's pending synthetic confirmation
      after a safe actionable target is available; do not bypass UI safeguards.

- [x] Port and verify the handoff-preservation fix in the integration checkout,
      retaining nested metadata and synthetic Git isolation; committed as
      71a18939. Local SSH signature trust verification remains separately open.

Prior claims that the local inventory configures NeuroLink are superseded.
Complete each item only with observable verification evidence.

- [x] Implement the bounded asynchronous canonical execution-target source
      adapter after red cases for mismatch/private failure, direct Node/entry,
      forced provider/model/version arguments, no global fallback and profile
      refusal. Preserve legacy behavior and process/cancellation fixtures;
      no SDK/network/configuration/lifecycle/signing operations.
      Initial preparation-cancellation race reproduced with a barrier,
      corrected and directly reviewed; manually ported after compile reds.
      Accepted pending cancellation prevents startup, reservations clean up
      on failure/drop/completion; synthetic Node tests use cleared children.
      Main poisoned-registry cleanup red/fix added; 61 Rust/four ignored pass.
- [x] Add explicit GUI activation and propagate the six-field selected target
      to all CLI adapters. Invalidation disables selected actions rather than
      restoring another CLI; keyed results and pending responses reset.
- [x] Verify selected execution source integration, rebuild normal packages
      with SBOMs, and keep actual native/Linux/WSL/signing evidence separate.
      116 frontend/34 Node/61 Rust/four ignored/lint/types, fresh profile
      opt-in one pass, browser synthetic replay and normal MSI/NSIS/SBOMs pass.
      This source-only evidence does not close packaged native/SDK delivery.

- [x] Reconcile and verify the isolated provider catalogue IPC source lot
      against the main six-field canonical DTO; production must read only
      bounded ordinary declarative source files, never import SDK modules or
      create/delete profiles. Main source suites and actual 117-contract
      native/frontend roundtrip pass; signed/native certification stays open.
- [x] Add red/green provider response and prepared interface cases for source marker,
      exact installation context, metadata/alternative requirements,
      search/details, pending/stale results and fixed private failures.
      Main binding now passes; standalone evidence below is historical.
- [x] Bind the verified catalogue to the Installation candidate without
      claiming active CLI execution, connected providers or enabled writes.
      Actual native DTO replay, canonical requests, private/pending/stale
      handling, navigation and 699/499/337px tables pass. Normal installers
      and SBOMs rebuilt; packaged native transport remains unverified.

- [x] Implement search and recommendation ranking forms after red cases
      for scores/reasons/alternatives, known empty output, invalid/private
      shapes, effective preferences and stale contexts; do not expose
      ignored flags or hard-filter claims. Source suites, guarded actual SDK
      and final production browser assets pass; this is source-only evidence.
- [ ] Verify signature trust and packaged native, Linux and WSL ranking workflows.
- [x] Integrate canonical read-only installation discovery source on Windows,
      Linux and selected WSL before provider catalogue/persistence wiring.
      This is discovery, not lifecycle or platform certification.
- [x] Port discovery/probe with typed async IPC and profile refusal; first
      reproduce missing-handler and missing-form reds, then verify scoped
      candidate metadata, failure/privacy, pending/stale and context resets.
      Inspection alone must not be labelled active execution or connection.
      Source tests, main production WSL and synthetic current browser pass;
      packaged native and Linux certification remain open.
- [x] Wire the inspected canonical candidate into provider/catalogue and
      execution contexts without silently falling back to another global CLI.
      Source integration is verified; packaged native transport remains open.
- [x] Implement the verified model-comparison form and structured summaries;
      first add red tests for valid selections, SDK-discarded references,
      malformed/private output and changed context. Isolated real SDK
      comparison plus current browser and executable fixtures verify source,
      not packaged native transport or signed delivery.
- [ ] Verify signature trust and packaged native/Linux/WSL comparison workflows.
- [x] Replace the model-resolution Execute-only gap with a registry selector,
      alias form and full read-only SDK detail table; verify selected context,
      version/exit/decoding failures, stale responses and real SDK output.
- [ ] Verify signature trust and packaged native resolution UI,
      Linux and WSL; synthetic browser and isolated SDK checks are not delivery.
- [x] Port Windows generic-command containment without experimental service
      wiring; reproduce cancellation and normal-root-exit pipe leaks here
      before the port, and verify owned descendants, unrelated sentinels and
      bounded startup cleanup in the current checkout's Rust suite.
- [ ] Verify the signed candidate and packaged Windows process containment;
      the prior native-profile lot was committed separately as 3c1b93ad.
- [x] Replace the model statistics process-output shortcut with a
      version-checked JSON adapter and tables; test malformed output,
      stale responses, selected context and failure without source disclosure.
- [ ] Verify signature trust and validate statistics; complete actual
      packaged GUI and Linux/WSL verification rather than treating browser
      mocks or the isolated SDK process as full delivery.
- [x] Port and verify structured configuration inspection source, including
      masking, independent imports and source/draft labels. Existing-file
      editing remains a separate mandatory implementation task.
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
- [x] Specify the narrow two-parent merge version exception across the
      constitution, agent rules, product/merge specs and operator docs. Keep
      ordinary one-parent `z + 1`, `y` progression, explicit `x` authorization,
      signatures and exact-tree safeguards unchanged.
- [x] Add targeted red governance tests before production edits: a source
      accumulated through valid ordinary versions to `0.3.3` merges above
      target `0.1.0`; numeric multi-digit ordering; equal/lower versions;
      mixed/malformed target, source and candidate versions; x-change refusal;
      and zero/one/two/three-parent handling. The focused suite was red before
      implementation (22 passed, six new expected failures).
- [x] Implement merge-only source-version validation while preserving ordinary
      staged/first-parent validation. Verify unknown refs, candidate-tree
      identity, synthetic Git isolation and signed candidate validation remain
      fail-closed; focused version/governance tests now pass 32/32.
- [x] Run full `npm exec --yes pnpm@10 -- checks` with `SYFT_BINARY` set to the
      supplied Syft 1.34.1 executable and `NEUROLINK_GUI_TEST_PROFILE` unset.
      131 frontend/41 Node, lint, build, 73 Rust (six ignored), SBOM tests and
      Windows debug bundles pass.
- [ ] Version and commit this policy change as ordinary patch `0.3.15`;
      synchronize all four app version locations, run required checks/SBOM,
      verify exact staged diff and signed Conventional Commit, then update
      machine-readable handoff with results and next action.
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
