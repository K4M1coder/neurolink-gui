# NeuroLink GUI verification checklist

## Project MCP file discovery

- [ ] Verify native and WSL discovery finds the synthetic project MCP file and
      preserves fixture contents, while retaining existing dotenv discovery.
- [ ] Validate the exact staged tree independently of other uncommitted lots.

## Delivery handoff preservation

- [x] `node --test scripts/git-hooks/isolation.check.mjs`: nine passed,
      including resume/handoff metadata and Git isolation sentinels.
- [ ] Validate the signed committed candidate; source tests alone do not
      certify integration or delivery.

Earlier unit-test and package results did not demonstrate real NeuroLink
integration, WSL configuration behavior or complete secret protection.
These claims are superseded and require new evidence.

- [ ] End-to-end installation, update, configuration, provider setup and owned
      instance restart require no typed commands or raw configuration text.
- [ ] Harness connection targets and changes are previewed, confirmed and
      recoverable, with compatibility verified for the selected NeuroLink version.
- [ ] Effective configuration identifies sources, precedence and unknowns.
- [x] Individual failed environment probes remain unknown, with redacted
      messages and disabled dependent actions. Two synthetic UI cases failed
      before the fix; all 11 shell UI tests and 4 targeted Rust environment
      tests passed. Version probes reject nonzero exits, invalid UTF-8 and
      non-version output. WSL UTF-16LE (with/without BOM) and UTF-8 names decode
      without NULs; malformed encodings fail. Synthetic browser preview at
      800x600 and 1000x700 shows both errors without horizontal overflow and no
      advanced command selector. The selector remains available in Execute;
      this is not native Tauri evidence.

## OpenAI creation (source branch evidence)

- [x] OpenAI new-file creation: malformed input, collisions and permission
      failures leave existing data unchanged; secrets never enter logs.
- [ ] Imported and manually entered values produce a fresh configuration
      read by NeuroLink 13.20.6 in an isolated subsequent process end-to-end
      through the packaged UI. The UI IPC was mocked; native creation and
      two fresh real CLI processes were tested separately.
- [x] Platform permissions and mock UI rendering are verified or explicitly
      reported as unavailable.
- [x] `cargo test --offline --manifest-path src-tauri/Cargo.toml --locked
      openai_create`: five Windows create tests passed; the optional real CLI
      test was run separately with synthetic home and network blocked.
- [x] `npm exec --yes pnpm@10 -- test`: 63 frontend and eight Git tests
      passed after removing inherited `GIT_*` variables.
- [x] `npm exec --yes pnpm@10 -- lint` and `npm exec --yes pnpm@10 -- build`
      passed with Syft 1.34.1.
- [x] `cargo test --offline --manifest-path src-tauri/Cargo.toml --locked`:
      30 passed; the optional CLI and known Windows cancellation tests were
      ignored in that run. The optional CLI test passed when run explicitly.
- [x] Mocked browser preview at 800x600 and 1000x700: no horizontal overflow,
      masked key, cleared key after mocked success, and WSL disabled.
      This does not verify packaged Tauri IPC.

## Shared verification

- [x] Integrated `e19780d` at 0.2.10: `npm exec --yes
      --package=pnpm@10.34.9 -- pnpm checks` passed versions, 65 frontend,
      32 Node, lint, three SBOM regressions, build, 34 Rust tests (two
      ignored), standalone Cargo/SBOM and MSI/NSIS packaging. The optional
      OpenAI read-back passed separately. Protected config/index/HEAD stayed
      unchanged. These packages are not a native UI smoke test.
- [x] Debug-only native test fixture: five `startup_profile::tests` passed
      in the normal build. With a fresh compile-time test root, `cargo test
      --offline --manifest-path src-tauri/Cargo.toml --locked
      isolated_profile_enforces_command_boundaries -- --ignored --exact
      tests::isolated_profile_enforces_command_boundaries` passed: WSL and
      foreign creation refused, sentinel preserved, synthetic `.env` created
      only inside the root. The tested fixture was removed afterward.
      A Node preload path-escaping regression and a wrong Windows constant
      namespace were corrected before these passing runs.
- [ ] Native app launch and test-form submission approved and verified.
      Specific approvals were unavailable; no native launch or submission
      was performed for this lot.
- [x] Normal 0.2.11 checkout, with the compile-time profile variable unset:
      `npm exec --yes --package=pnpm@10.34.9 -- pnpm checks` passed 65
      frontend, 32 Node, lint, three SBOM cases, build, 40 Rust tests
      (three ignored), standalone Cargo/SBOM and MSI/NSIS packaging.
      Protected config/index/HEAD stayed unchanged. Its candidate check
      inspected committed 0.2.10; the new staged version is checked separately
      by the normal commit hook.
- [x] Integrated OpenAI form, import and existing shell protections:
      targeted Vitest run passed 24 tests. Five Windows create tests passed;
      `openai_create_is_read_by_fresh_neurolink_processes` passed explicitly
      with synthetic home, fake credentials and blocked provider networking.
      This still does not verify packaged Tauri IPC.
- [x] `node --test scripts/git-hooks/isolation.check.mjs` verifies inherited
      Git directory, worktree, common directory and index variables cannot
      change a separate synthetic repository's configuration or index.
- [x] Failing-child regressions detect deliberate synthetic config/index
      differences and preserve the diagnostic fixture; an unchanged repository
      does not hide the child's failure. Two new difference cases failed before
      the fix. `node --test scripts/git-hooks/version.check.mjs
      scripts/git-hooks/isolation.check.mjs`: 11 passed. Shared config/index
      SHA-256 hashes remained unchanged across the tests.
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

## Merge governance

- [x] Controlled global configuration and template hooks cannot run in synthetic
      fixtures or candidate checks, on success or failure: four regressions.
- [x] Caller signing, local synthetic hooks and sentinel preservation verified.
- [x] Source `3efd324` at `0.1.5`: 29 targeted Git tests and the normal hook
      passed (43 frontend, 29 Node, lint and Cargo check); coordinated main
      index, recovery index and shared configuration remained unchanged.
- [x] Full checks on the integrated candidate. Earlier source checks passed
      their commands but the fingerprint phase overlapped the manager's commit.
- [ ] Linux CI and authorized server rulesets verified.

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

