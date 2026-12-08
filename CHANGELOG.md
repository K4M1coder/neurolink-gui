# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Application versions follow the project-specific `x.y.z` policy in the
constitution.

## [Unreleased]

## [0.3.16] - 2026-12-08

Intended publication: **prerelease**. The GUI is incomplete and is not
certified for all NeuroLink operations or platforms. Existing configuration
file saves and dedicated account mutations remain disabled; provider, key,
connection and MCP management CRUD and owned server lifecycle are not
complete. New OpenAI file creation is limited to native Windows NTFS; the
advanced runner remains available and is not subject to all dedicated-form
restrictions. Windows debug packages and synthetic/source tests do not certify
packaged desktop workflows, native Linux or selected WSL end-to-end behavior.
Other platforms are not supported or certified.

### Added

- Discover an existing project `.mcp-config.json` alongside other local and
  selected WSL configuration files; discovery does not execute its contents.
- Inspect JSON MCP file declarations in Configuration with exact server names,
  search, pagination and masked selectable field details, including unknown
  fields and malformed entries.
  Inspection does not trust, execute or connect servers or edit files.
- Inspect stored account metadata from a selected NeuroLink 13.20.6 runtime
  or an explicit token-store file without importing the SDK. Search/page exact
  stored keys and inspect token-field presence, disabled flags and raw expiry.
  Distinguish missing/corrupt files, bound reads and preserve source bytes.
  This is source-tested metadata inspection, not authentication certification.
- Generate text from a selected 13.20.6 installation using model/provider
  selectors and prompt, system and numeric fields with explicit cost consent.
  Validate bounded JSON results, retain them during navigation and use the
  shared cancellation controls without copying prompts into Execute or logs.
  This is partial text coverage, not media, streaming or native certification.
- Explicitly activate an inspected 13.20.6 installation for all CLI actions,
  with canonical Node/entry routing, per-action revalidation and visible
  detected/selected/unavailable context. Activation does not run the CLI;
  selected command discovery requires an explicit action. Invalidated targets
  disable actions instead of silently falling back.
- Inspect the selected installation's verified declarative provider catalogue
  with search, pagination, identity/alias details and credential/environment
  field names. This source-only catalogue does not represent configured
  connections, import SDK code or activate CLI execution.

- Inspect a trusted Node executable and selected NeuroLink package directory
  from an Installation form and canonical-path table, including selected WSL.
  Inspection alone does not activate this candidate; no SDK import, CLI
  execution or connection test is performed by inspection.
- Search SDK model rankings and recommendations from preference forms with
  scores, attributed explanations, alternatives and full details. Preferences
  are not strict filters or guarantees, and SDK scores are not percentages.
- Compare selected registry models and aliases with SDK detail and summary
  tables; reject incomplete selections instead of accepting silently dropped
  references.
- Resolve registry models and aliases from a form and inspect full SDK model
  details in a read-only table without opening the advanced runner.
- Display model registry totals, breakdowns and pricing in tables through
  a version-checked JSON workflow instead of the advanced output pane.
- Inspect dotenv, JSON and YAML configuration as searchable, masked field
  tables; import files independently and opt in to raw viewing or export.
- Windows debug-only native verification profile with isolated process and
  application-storage inputs, credential removal and a Node network guard;
  normal builds remain unchanged. This fixture is not an OS sandbox.
- Signed, isolated merge-candidate preflight and merge-queue CI checks.
- Create a new OpenAI `.env` from a masked form or a strict OpenAI-only
  import in an explicitly selected native Windows NTFS directory.
- Tauri 2 desktop shell for Windows, Linux, and WSL.
- Shell-free NeuroLink subprocess runner with streaming and cancellation.
- Dynamic NeuroLink command-help discovery.
- Agent Manager constitution, resume protocol, and branch-aware hooks.
- Local environment inspection and NeuroLink npm install/update/uninstall management.
- Dedicated Configuration, Providers, Authentication, Models, and Execute surfaces.
- Interactive stdin bridge for CLI setup and authentication prompts.
- Local-only inventory notes for accounts, key references, providers,
  connections, and models; these do not configure NeuroLink.
- Direct NeuroLink configuration discovery and advanced text editing.
- Persistent, searchable activity logs.
- Provider, model and account discovery from the selected NeuroLink runtime.
- Account removal, Codex login import, and proxy-pool enable/disable workflows
  were added but are temporarily unavailable pending safe concurrency handling.
- CycloneDX SBOMs for JavaScript and Rust dependencies in application builds
  and Tauri packages; Syft 1.34.1 is required.

### Changed

- Permit a genuine two-parent merge candidate to retain its internally
  consistent source-parent application version when it is numerically newer
  than the target-parent version; ordinary commit increments, major
  authorization, signed-candidate validation and branch safeguards remain
  unchanged.
- Keep the optional advanced command selector in Execute, not in the primary
  installation and resource-management workflows.
- Define command-free configuration, owned-instance lifecycle, verified harness
  connections and effective-configuration provenance as completion requirements.
- Increment the application patch component for every commit; increment the
  minor component for a major implementation and reserve major-component
  changes for the project owner's explicit decision.
- Show only discovered accounts, providers and models; explain that key and
  connection discovery is unavailable. Historical local inventory remains
  untouched in browser storage.
- Disable Linux configuration saves in the form because concurrent writes can
  race replacement; Windows and WSL saves remain unavailable.
- Preserve Windows paths and quoted prompts as separate CLI arguments.
- Discover the selectable command list from the installed NeuroLink top-level help.
- Apply working directories and explicit distributions consistently to WSL discovery and execution.
- Expand secret-shaped output redaction for bearer tokens and JWT values.
- Keep newly recorded activity logs free of raw CLI arguments and use a new
  log store so earlier entries are not silently re-exported.
- Export activity logs with generic messages and validated metadata so
  historical free-text messages are not exported.

### Fixed

- Replace dedicated SDK account listing with pure token-store inspection so
  corrupt files are not quarantined by a supposedly read-only refresh. Remove
  the unscoped status button from this view; advanced commands remain separate.
- Reserve CLI sessions before asynchronous target preparation so accepted
  pending cancellation prevents CLI startup. Clean reservations on preparation
  failure, dropped requests and completion, including logged poisoned-registry
  cleanup; retain the existing runtime failure policy.

- Prevent inherited Node coverage/cache/warning settings from creating files
  during read-only installation inspection; use a minimal host environment
  and an empty selected WSL process environment.
- Preserve installation-inspection paths when the environment probe finishes
  for an unchanged WSL selection.
- Contain native Windows command trees before execution and terminate owned
  descendants on cancellation or normal root exit, avoiding leaked output
  pipes; report startup cleanup failures without an indefinite wait.
- Preserve nested and unknown non-secret delivery metadata during agent
  resume and handoff instead of discarding acceptance criteria and evidence.
- Report individual environment inspection failures as unknown instead of
  missing software; reject invalid version output and decode WSL UTF-16
  distribution names without embedded NUL characters.
- Verify protected Git configuration and index even after failed synthetic
  subprocesses, retaining unexpected changes for diagnosis instead of deleting
  the affected fixture.
- Isolate synthetic Git repositories and candidate checks from external Git
  global/system configuration and templates while retaining caller signing.
- Pin the Windows-compatible native packaging pre-build pnpm invocation.
- Isolate Git version tests from inherited hook variables to prevent writes
  to another repository's configuration or index.
- Keep newer provider and model discovery results when an older request
  finishes later.
- Ignore stale environment inspections and clear outdated installation status
  when the latest inspection fails.
- Resolve the WSL executable independently of the Windows executable.
- Register process listeners before launching and consume both output streams.
- Reject native configuration saves when the loaded content changed externally
  and give backups unique names.
- Clarify that CLI validation checks the active configuration, identify local
  note actions, and prevent edits or target changes while saving.
- Improve local-note dialog keyboard handling, small-window scrolling and
  primary-control contrast.
- Report CLI output decoding, stream-read and event-delivery errors instead
  of treating incomplete output as a successful run.
- Deliver CLI completion through the command response so a lost completion
  event cannot leave the interface waiting indefinitely.
- Warn that all local notes are stored unencrypted instead of implying that
  their free-text fields prevent secrets from being saved.
- Prevent overlapping visible CLI runs, retry cancellation during startup,
  and isolate blocked process input from other sessions.
- Preserve newer interactive input while an earlier response is being sent.
- Clear both current and legacy activity logs after explicit confirmation,
  and report storage failures.
- Generate SBOMs for direct Vite builds as well as package-script builds.
- Generate SBOMs for standalone Cargo builds, including regeneration when
  an inventory is missing; Cargo builds now require Node.js and Syft.

### Security

- Protect new OpenAI files with a private Windows ACL, refuse collisions and
  reparse-point paths, and leave existing configuration writes disabled.
  OpenAI creation is unavailable on Linux and WSL.
- Disable configuration saves on all platforms until their file permission and
  conflict handling guarantees are implemented; raw configuration viewing,
  exporting and backup creation require warnings.
- Disable account mutations in the dedicated interface until concurrent
  external writes to NeuroLink's token store can be protected safely.
- Remove the configuration-screen CLI reset and export shortcuts while their
  safe backup and secret handling are unverified.

### Removed

- Local-only inventory screens and note CRUD, and the unverified provider
  connectivity shortcut. None of these removed notes configured NeuroLink.

## [0.1.0] - 2026-11-27

### Added

- Initial public repository and React/TypeScript/Tauri scaffold.
- Windows MSI and NSIS debug packaging.
- Vitest and Rust unit-test foundations.
