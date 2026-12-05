# NeuroLink GUI verification checklist

Earlier unit-test and package results did not demonstrate real NeuroLink
integration, WSL configuration behavior or complete secret protection.
These claims are superseded and require new evidence.

## Merge governance

- [x] Controlled global configuration and template hooks cannot run in synthetic
      fixtures or candidate checks, on success or failure: four regressions.
- [x] Caller signing from global config, local synthetic hooks and sentinel
      config/index preservation verified by Git regression tests.
- [x] `node --test scripts/git-hooks/version.check.mjs
      scripts/git-hooks/isolation.check.mjs scripts/git-hooks/merge-check.node-test.mjs`:
      29 passed with the coordinated main, recovery and config fingerprints.
- [ ] Full project checks on the final integrated candidate; the earlier full
      run passed its commands but its concurrent-index fingerprint phase failed.
- [ ] Actual project hook execution verified during the signed follow-up commit.
- [x] Named contaminated-environment test and real synthetic pre-commit hook
      passed; sentinel config, index, refs and file compared even on failure.
- [x] Recovery index and shared config SHA-256 remained unchanged after tests.
- [x] `pnpm test:governance`: 16 passed; `pnpm test`: 43 frontend and
      24 Node tests passed before the final release-mode separation.
- [x] Windows lint, SBOM tests, frontend build, Rust tests (25 passed, one
      pre-existing ignored case), standalone Cargo/SBOM regression, MSI and
      NSIS debug packaging passed before the final release-mode separation.
- [x] `pnpm release:check` fails as expected because `0.1.4` is unreleased;
      no release entry was fabricated and the checker was not changed.
- [ ] Full governance and project checks on the final candidate.
- [ ] Signed commit with active hook and synchronized `0.1.4`.
- [ ] Linux CI and server rulesets verified by an authorized administrator.

- [x] `node --test scripts/git-hooks/isolation.check.mjs` verifies inherited
      Git directory, worktree, common directory and index variables cannot
      change a separate synthetic repository's configuration or index.
- [ ] Staged application versions match and each new commit advances z by one;
      y changes only for major implementation and x only with owner approval.
- [x] Synthetic UI tests verify local inventory is hidden, never accessed and
      unchanged after log clearing; discovery, logs and installation remain.
- [x] A synthetic Linux configuration opens with save disabled and no write
      IPC; the form explains the concurrent-write limitation.
- [x] `npm exec --yes pnpm@10 -- test`: 43 passed.
- [x] `npm exec --yes pnpm@10 -- lint` and `npm exec --yes pnpm@10 -- exec tsc -b`.
- [x] `npm exec --yes pnpm@10 -- build` with Syft 1.34.1.
- [x] `cargo test --manifest-path src-tauri/Cargo.toml --locked` with Syft
      1.34.1: 24 passed, one known Windows cancellation test ignored.
- [x] Browser-only preview at 1000x700 (providers) and 800x600
      (configuration); no Tauri runtime or real resources were exercised.

The isolated branch used for the UI tests predates the separate backend
protection against direct Linux `write_config` IPC.
- [ ] Capability matrix covers the installed version and unsupported actions.
- [ ] Real source-backed provider connection survives restart in isolation.
- [ ] Accounts, keys, providers, connections, models and MCP show their source.
- [ ] Unsupported mutations are visibly unavailable.
- [ ] Configuration conflicts, failure preservation and unique backups pass.
- [ ] Synthetic secrets are absent from logs and safe exports.
- [ ] Immediate output, concurrent streams, exit status and cancellation pass.
- [ ] Native and WSL process and configuration scenarios pass or are reported
      explicitly as not verified.
- [ ] Keyboard and small-window workflows are reviewed on a rendered GUI.
- [ ] Each supported build generates valid JavaScript and Rust SBOM artifacts
      and packaging/CI preserves them; generation failure fails the build.
- [ ] `npm exec --yes pnpm@10 -- test`
- [ ] `npm exec --yes pnpm@10 -- lint`
- [ ] `npm exec --yes pnpm@10 -- build`
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml`
- [ ] `npm exec --yes pnpm@10 -- tauri build --debug`
- [ ] `npm exec --yes pnpm@10 -- release:check`
- [ ] Packaged application smoke test, changelog, handoff and commits.

Partial evidence (not sufficient to close the checks above): the isolated
browser preview at 800×600 showed the account and configuration views;
the local-note dialog received focus, trapped Shift+Tab and restored focus
after Escape. The preview does not exercise Tauri or actual resources.
The previously built desktop application displayed Installation and
Users & accounts; other packaged workflows remain unverified.

The fake-process tests cover read and output-delivery errors, invalid UTF-8,
large simultaneous streams, nonzero exit and cancellation. The direct Vite
build SBOM test verifies both successful generation and failure when Syft is
missing. `node --test scripts/sbom/cargo.check.mjs` passed in an isolated
Cargo target: a direct build generated both inventories, deleting them caused
regeneration, and a missing Syft failed the build without leaving inventories.
An isolated native CLI store confirmed that enabling and disabling a selected
synthetic account persists across CLI invocations without changing another
account. A mocked browser preview checked the account actions and confirmation;
this is not an end-to-end Tauri test.

Focused frontend tests also cover confirmed clearing of current and legacy
logs, including partial storage failures, and preservation of newer interactive
input while a previous send is pending. These do not replace the packaged
application smoke test.

The Windows descendant-cancellation regression test is intentionally ignored
in normal runs. Running it explicitly demonstrates that a synthetic descendant
can survive cancellation and keep output pipes open; this is not a passing
cancellation scenario.

NeuroLink 13.20.2 token-store locking is best-effort and can proceed unlocked.
The isolated sequential account tests do not establish safety against concurrent
CLI or proxy writers.

An isolated Linux reproduction of read-then-rename lost concurrent updates.
Native saves are blocked on all platforms; the Linux-specific no-modification
test still needs execution on Linux.

