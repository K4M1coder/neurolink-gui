# NeuroLink GUI verification checklist

## Project MCP file discovery

- [ ] Verify native and WSL discovery finds the synthetic project MCP file and
      preserves fixture contents, while retaining existing dotenv discovery.
- [ ] Validate the exact staged tree independently of other uncommitted lots.

## Two-parent merge version exception

- [x] Record measurable rule and fail-closed boundaries in the constitution,
      AGENTS, product/merge specs, tasks, checklist, changelog and operator
      documentation before changing the candidate validator.
- [x] Red tests demonstrated a source with several valid ordinary version
      commits at `0.3.3` is accepted over target `0.1.0`, while candidate
      versions remain exactly source and numeric comparison is component-wise
      (`0.10.12 > 0.9.10`); the exact signed candidate still binds parents/tree.
- [x] Equal/same and lower-source merges, mixed versions in target/source/
      candidate, malformed version data, unauthorized `x` changes, zero-parent
      candidates and octopus candidates fail closed; an ordinary one-parent
      commit still requires exact `z + 1`. Focused command
      `node --test scripts/git-hooks/version.check.mjs
      scripts/git-hooks/merge-check.node-test.mjs`: 32 pass, zero failures.
- [x] Focused governance tests pass, then normal test/lint/frontend build,
      locked Cargo tests, package checks and Syft 1.34.1 SBOM checks pass with
      `NEUROLINK_GUI_TEST_PROFILE` unset. `npm exec --yes pnpm@10 -- checks`
      passed: 131 frontend tests, 41 governance/Node tests, lint, build,
      three SBOM generator tests, 73 Rust tests (six explicitly ignored), one
      standalone Cargo/SBOM regression, and Windows MSI/NSIS debug packaging.
- [ ] Commit is an ordinary signed `0.3.15` Conventional Commit with the
      required Copilot trailer; exact SHA, synchronized version, clean status
      and validation limitations are recorded in the handoff. No push,
      release, branch creation, hook bypass or signer change.

## Declared MCP configuration source

- [x] Public 13.20.6 JSON project-file/trust and external-loader source read
      without SDK import. Requirements/plan/tasks preceded implementation.
      Four real parser/App reds and one native discovery red reproduced.
- [x] `pnpm exec vitest run src\lib\config-inspection.test.ts
      src\lib\inventory-removal.ui.test.tsx`: 54 pass, including unknown/literal
      fields, malformed/empty maps, invalid entries, masking/refusal,
      100-field detail pages, server paging/search, reopening and no execution.
      Full `pnpm test`: 131 frontend and 34 Git-safety Node pass.
- [x] `cargo test --manifest-path src-tauri\Cargo.toml --locked --offline
      discovers_project_mcp_configuration`: one pass after the red.
      Full normal Cargo: 73 pass, five ignored.
      `Get-Content -Raw -LiteralPath
      'C:\Users\cthed\.copilot\session-state\d578d76b-295d-4b00-be4c-f6a744898d57\files\mcp-discovery-wsl-check.mjs'
      | wsl --distribution Ubuntu-24.04 --cd 'E:\neurolink-gui' --exec
      /usr/bin/node --input-type=module` runs the extracted production Python
      discovery script under isolated HOME/cwd: MCP and existing dotenv found,
      synthetic bytes/entries unchanged, no SDK. Native Linux GUI/WSL IPC
      certification remains separate.
- [x] Cua-only standalone component with synthetic props verifies literal
      names, masked details, keyboard Return selection, 21-server pages 1-3,
      zero matches for hidden values and one match for a server name.
      Actual CSS viewport 800x600, document width 785; table/detail widths fit.
      Initial user-input interruption was reobserved before the same retry.
      The fixture omitted index.css and was corrected; a 500px native window
      cropped the fixed 800px CSS viewport, so it was maximized, not counted
      as a 500px responsive pass. No reveal warning, file/form submission,
      SDK or native app launch. Chrome is now about:blank/prior size restored;
      both owned fixture helpers stopped. This is component evidence, not
      packaged App, all-size, connection, trust or runtime MCP certification.
- [x] `pnpm lint`, `pnpm build` and normal profile-unset
      `pnpm tauri build --debug -- --locked --offline` pass with explicit
      SYFT_BINARY. Final assets index-BGHjAmHm.js / index-DoZ_NNnJ.css.
      CycloneDX 1.6: JavaScript 183/Rust 443.
      MSI6258688 bytes SHA2566FA389D0C9DA9D5A48015B30CB90F442F51AF22020BCDAA99BDE05EC58151EA3;
      NSIS3730661 bytes SHA256314C04E4A221B61E783C4939277D27DFD05AA79E45EE766BE7094D74899BA45C.
      These supersede the account-only packages below. Protected Git
      config/index and all 12 staged files unchanged; no signing/commit.
- [ ] Runtime MCP CRUD/trust/connections, safe existing-file writes,
      full native/platform UI, signatures and release remain open.

## Read-only stored accounts source

- [x] Actual asynchronous Rust/WSL command boundary, not only the Node
      probe: `$env:NEUROLINK_ACCOUNT_WSL_CHECK='1';
      cargo test --manifest-path src-tauri\Cargo.toml --locked --offline
      account_store_ipc::tests::account_store_live_wsl_synthetic_end_to_end
      -- --ignored --exact --nocapture`: one pass. Normal build profile,
      explicit SYFT_BINARY, existing Ubuntu-24.04 Node, exclusive owned
      temporary declarative package and explicit synthetic token files.
      Modern encoding uses HOME obtained by the production WSL helper;
      genuine legacy projected output exceeds 9 MiB and remains below
      13 MiB. Missing is exact, corruption fails privately, SDK entry never
      executes, and bytes/entries/inodes/modes/mtime/ctime remain unchanged.
      Fixture removed only after success. Full
      `cargo test --manifest-path src-tauri\Cargo.toml --locked --offline`:
      73 pass, six opt-in/profile tests ignored.
      `rustfmt --edition 2024 --check src-tauri\src\account_store_ipc.rs`
      passes. Shared Git config/index hashes unchanged. Test-only code:
      no application behavior/version, installer or UI changes.
      This supersedes the earlier native HOME/command-boundary gap,
      not packaged frontend IPC or actual authentication certification.

- [x] Public 13.20.6 SDK source establishes default home, schema/codecs and
      the quarantine side effect. Specifications preceded implementation.
      One missing-module parser-suite red and three missing-button App UI
      reds preceded the dedicated metadata workflow.
- [x] Native source prepared on isolated account-snapshot-a13ea75b, reviewed
      and ported without replacing the main library or frozen index.
      Narrowed key/path/DTO reds preceded corrected strict bounds.
      `node --test src-tauri\tests\account_store.node-test.mjs`: 18 pass,
      one Windows symlink-creation skip. Actual valid legacy projection
      exceeds 9 MiB; file remains bounded to 8 MiB, stdout to 13 MiB.
- [x] `cargo test --manifest-path src-tauri\Cargo.toml --locked --offline
      account_store_`: 11 pass, one profile-specific ignored.
      Full normal suite: 72 pass, five ignored. Synthetic entry/preload
      markers never execute; file bytes/directories and private output
      invariants pass. No real token store or SDK entry was executed.
- [x] `pnpm exec vitest run src\lib\account-store.test.ts
      src\lib\accounts.ui.test.tsx src\lib\inventory-removal.ui.test.tsx`:
      52 pass, including forced mutation refusal and literal metadata,
      missing/error, paging/search, pending navigation and stale context.
      Full `pnpm test`: 127 frontend and 34 Git-safety/Node pass; lint passes.
      Initial full-suite failure identified retired Sync/form fixtures;
      adapted safety fixtures and preserved the refusal handlers.
- [x] `pnpm build`, `pnpm tauri build --debug -- --locked --offline`
      with profile unset and explicit SYFT_BINARY pass. Assets:
      index-DzdPHTi7.js / index-D8cabc3D.css. CycloneDX 1.6: JS183/Rust443.
      MSI6258688 bytes SHA256998F2298D5D93FD1C21E37AF8E390BD4FCE51E688525AE0E0F9B0D20BC289012;
      NSIS3728963 bytes SHA256E5CC3060BBF3F0AC8AE4D713766C15BD2F82FDE3ED778487616B74B23D0687E7.
      These supersede the earlier generation-only package hashes.
- [x] Installed Ubuntu-24.04 Node v22.22.0 runs the account-reader suite:
      21 pass, no skips. Codec fixtures use synthetic homes on the mounted
      checkout; FIFO and unreadable-file fixtures use owned POSIX temporary
      directories. Links/FIFOs are rejected without blocking; inaccessible
      files fail privately with unchanged bytes, permissions and entries.
      Command from the Windows checkout:
      `wsl --distribution Ubuntu-24.04 --cd 'E:\neurolink-gui' --exec
      /usr/bin/node -e "const c=require('node:child_process');
      const p=require('node:path'); const r=c.spawnSync(process.execPath,
      ['--test',p.join('src-tauri','tests','account_store.node-test.mjs')],
      {stdio:'inherit'}); if(r.error)throw r.error;
      if(r.signal)throw new Error(r.signal); process.exit(r.status);"`
      Windows rerun: 18 pass, three explicit platform/permission skips.
      No SDK entry, actual credential file or production reader code changed.
      This validates the Node probe, not the native WSL IPC/home adapter.
- [ ] Permitted interactive rendered checks. Cua-only synthetic preview
      initially hit a user-input interruption and an inline fixture
      script-ending bug; both were handled without a production workaround.
      Corrected fake bridge loads Windows13.20.6 and prepared paths; AX
      confirms actual800x600 viewport. Inspection/activation/read actions
      await specific approval; no SDK, credentials or native fallback exist.
      The approval request returned user unavailable, not consent: no form
      was submitted. Owned Chrome was navigated to `about:blank` and restored
      to its prior window size; the helper remains stopped. Restart/reprepare
      the synthetic preview only for specifically approved submissions.
      Native Linux/live WSL IPC and packaged native delivery remain unverified;
      synthetic/source evidence is not certification.

## Basic text generation source (partial coverage)

- [x] A missing-module helper-suite red and three missing-Generate UI reds
      preceded named controls, exact literal arguments, private bounded JSON,
      consent refusal, cancellation and navigation/context handling.
      `pnpm exec vitest run src\lib\generation.test.ts src\lib\models.test.ts
      src\lib\inventory-removal.ui.test.tsx`: 54 pass; lint/type-check pass.
- [x] An additional real regression exposed prompt copying into Execute.
      The shared runner now leaves advanced drafts untouched for generation;
      the focused test failed before the fix and all 54 cases pass afterward.
- [x] `pnpm test`: 122 frontend and 34 Node pass. `pnpm lint`, `pnpm build`
      and `cargo test --manifest-path src-tauri\Cargo.toml --locked --offline`
      pass (61 Rust, four explicitly ignored). The final draft fix subsequently
      passed focused/lint/types and the normal locked/offline Tauri package build.
- [x] Browser synthetic transport verifies three explicit inspection/
      verification/model calls, distinct equal-ID provider choices, excluded
      image models, refusal with zero runs, exact six-field/literal requests,
      escaped content and ignored private metadata. At actual 800x600, the
      form's scrolling document makes the action reachable. An initial wrong
      runtime DTO and incomplete Tauri fixture were test-harness errors, not
      counted as successful replay.
- [x] Separate Chrome DevTools synthetic replay passed private JSON/API errors,
      nonzero exits, safe logs, invalid numeric refusal with zero runs, pending
      disable, navigation/cancel/prompt retention, result retention and untouched
      Execute drafts. Actual form widths 699/499/337 fit at 1000/800/400;
      controls have an 8px gap and wrap at 400. Native window resizing clamped
      400 to 500; CDP device metrics were used and actual 400 verified rather
      than falsely accepting the requested width. Full-page 800 render inspected.
      This replay uses synthetic confirmation; the first browser verified
      native confirmation refusal/success before its CDP failure.
- [x] Normal profile-unset locked/offline Tauri packages contain final
      `index-BWSRyHcw.js` / `index-Dr8HT5C1.css`, CycloneDX 1.6 JavaScript 183 /
      Rust 443. MSI: 6221824 bytes,
      SHA256 `03AA2E6748F8441F535B2EA3AA6F2C96B5327F1D44C41E1B774E124FCE8BAF34`.
      NSIS: 3704643 bytes,
      SHA256 `4D14FEFAD60BFD1A8A2443180F57843B73C3AD93778918F27D035484B0381D41`.
      Supersedes the earlier canonical-only packages. No native launch,
      SDK/provider billing, Linux/WSL, signing or whole-option certification.
- [x] Chrome replay navigated to `about:blank`; all three owned fixture globals
      absent. Git config/index retain their protected SHA256 values.
- [ ] Built-in browser still has an owned pending synthetic confirmation:
      CDP accept/reload fails. Computer Use found only the older configuration
      tab, no actionable confirmation; a tab click reported completion without
      changing selection and targeted Escape failed `no_viable_candidate`.
      Do not guess a modal target, force focus, submit real forms or bypass
      approvals. No actual SDK request is pending.

## Integrated selected execution source (not complete delivery)

- [x] Explicit activation and mandatory typed context propagation to every
      provider/account/model/statistics/resolution/comparison/ranking/help/
      advanced request. Two missing-button reds and an additional stale
      advanced-command red preceded their fixes. All 116 frontend cases,
      34 Node cases, lint and type-check pass.
- [x] Browser synthetic-transport replay: activation invokes only six-field
      verification; selected model/help requests preserve identity. Pending
      disable, stale path invalidation, generic private failures/logs and
      explicit detected-mode restoration pass. Advanced Run requires commands
      discovered for that target. Actual 1000/800/400px tables remain
      699/499/337px within parents; activation controls wrap with 8px spacing.
      Rendered 800px controls inspected; this is not native transport evidence.
- [x] Main normal Cargo: 61 passed/four ignored. Fresh compile-time profile
      opt-in boundary test: one passed using `--ignored`; the initial default
      ignored invocation is not counted as a pass. Four known profile files
      and eight empty directories inspected and removed without recursion.
- [x] Final normal locked Tauri debug build and three SBOM regressions pass.
      Assets `index-pT2HssEQ.js`/`index-Dv88jHHx.css`; CycloneDX 1.6
      JavaScript 183/Rust 443. MSI 6217728 bytes, SHA256
      `0C59E058BC65F97826B667E63CEBC64E5E164E6F9EBDF4E0B68F6365E328AF8C`;
      NSIS 3706987 bytes, SHA256
      `DC0BB548DBD439E15319E334502CA3425BB33C616E49E439F65A0BF9507DFC5F`.
      Supersedes catalogue-only installers below.
- [ ] Signed commits, packaged native GUI/real SDK workflows, Linux/live WSL,
      configuration persistence, owned lifecycle and complete GUI delivery.

## Execution response boundary (historical preparation evidence)

- [x] Two missing-function reds preceded six-field activation serialization
      and exact-candidate response validation in the existing installation
      module. Outcome-only fields are stripped; altered entry/Node/name/version,
      WSL distribution, unknown/private fields and unsupported matching
      versions are rejected with a fixed error. 44 focused provider/shell
      cases, all 114 frontend cases, lint and type-check pass. Handoff JSON
      and `git diff --check` pass; protected config/index hashes and the
      twelve frozen staged files remain unchanged.
- [x] Native selected-execution source port. Initial cancellation race
      reproduced and corrected using reservation and per-session launch gates.
      Corrected source directly reviewed and manually ported; additional main
      poisoned-registry Drop cleanup red/fix uses explicit logging and does
      not clear poison. Main Cargo: 61 passed/four ignored; synthetic Node
      tests run in environment-cleared owned children.
- [x] Explicit GUI activation and selected request builders verified SOURCE-ONLY
      as recorded above. Historical catalogue-only installers below are
      superseded; signed/native/platform delivery remains open.

## Integrated provider catalogue source

- [x] Two missing-binding GUI reds and native missing-module/handler red
      preceded the port. Final `pnpm test`: 112 frontend/34 Node; lint and
      build pass. Normal locked offline Cargo suite: 53 passed/four ignored.
- [x] Opt-in main native catalogue test and native-to-TypeScript roundtrip
      return 117 contracts without importing SDK/CLI/provider modules.
      An actual Cloudflare environment-to-credential mapping failure was
      reproduced, fixed and verified; owned TEMP watcher observed zero events
      despite inherited Node coverage/compile-cache settings.
- [x] Integrated App browser replay uses the actual native DTO with synthetic
      transport: canonical request, 117 choices/12 pages, alias search,
      `cloudflare-clef` environment-to-`accountId` mapping, restored candidate,
      pending disable, private failure/logs and stale-path invalidation pass.
      Actual 1000/800/400px viewports have both tables within their parent at
      699/499/337px. Correct 800px credential details screenshot inspected;
      the initial centre-clipped long-table capture is not visual evidence.
- [x] Fresh compile-time profile command-boundary test passes including
      catalogue refusal before Node guard removal. No desktop launch.
- [x] Normal `pnpm exec tauri build --debug -- --locked` passes with profile
      unset and session Syft. Assets `index-FrsD2vni.js`/`index-BEzVEhoA.css`;
      CycloneDX 1.6 JavaScript 183/Rust 443 components. MSI 6168576 bytes,
      SHA256 `E4A5FDC43F0F48EB9F8106D032356953DE08CC560309451F487B8F64F3D4A5FE`;
      NSIS 3677191 bytes, SHA256
      `3810B6B1D754C20DAC4D3372CD732E7D4A9F264DCA22E82A361DBD25E2B92F24`.
- [ ] Active selected-CLI execution, connection persistence, packaged native
      transport, native Linux/live WSL catalogue and signed delivery.

## Historical standalone preparation (superseded by main source evidence)

- [x] Missing parser and missing component imports produced genuine red
      suites before implementation. Six provider parser/discovery and 34
      existing/new shell interface cases pass together (40 focused tests).
- [x] Full `pnpm test` passes 110 frontend and 34 Node cases; `pnpm lint`
      and `pnpm exec tsc -b` pass. The effect-reset lint warning was removed
      by the existing keyed-context/unmount-invalidates-work pattern.
- [x] Final `pnpm build` passes with session `SYFT_BINARY`, assets
      `index-BCCyVe88.js` / `index-BEzVEhoA.css` and CycloneDX 1.6
      JavaScript 183/Rust 443 components. Normal
      `cargo test --offline --locked --manifest-path src-tauri\Cargo.toml`
      passes 50 tests with three ignored after supplying the existing Syft
      executable (initial missing-Syft build failed explicitly). Native
      packages were not regenerated for this unmounted prototype.
- [x] Standalone source component with synthetic browser IPC has 25 unique
      equal-name choices, ten-row paging, reachable page three, alias search
      and correctly grouped alternatives. Pending load is actually disabled;
      malformed/private output produces a fixed error and no tables.
- [x] Real DOM viewport checks exposed inherited 760px table minimum width
      at 400px. After the scoped override, both table widths are
      937/737/337px at actual 1000x700/800x600/400x300, within their parent
      and without overflow. Correct 800px detail screenshots inspected;
      the misframed 400px screenshot is not visual evidence.
- [x] Temporary standalone browser fixture removed by navigation; bounded
      provider-source-preview stopped. Main index/config hashes and all
      twelve existing staged file names remain unchanged.
- [x] Main Installation/Providers binding and production catalogue IPC.
      Corrected declarative acquisition is now ported and mounted; final
      source verification above supersedes this standalone preparation.
      SDK initialization/profile writes were removed from the production
      acquisition requirement. Native/Linux/WSL and signed delivery remain open.

## Canonical candidate inspection source port

- [x] Two missing-field GUI reds and native missing-module/handler compile
      reds preceded the port. Later real regressions reproduced inherited
      Node coverage/cache writes and WSL draft loss during an unchanged
      environment probe; both were corrected and gained focused tests.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm test` passed
      104 frontend/34 Node; after the draft correction, `pnpm exec vitest run`
      passed 105 frontend and `pnpm lint` passed. Normal `pnpm build` and
      `pnpm exec tauri build --debug -- --locked` passed types, both SBOMs,
      native compilation and MSI/NSIS packaging with the native profile unset.
- [x] `cargo test --offline --locked --manifest-path src-tauri\Cargo.toml`
      passed 50 tests with three opt-in cases ignored. A separate
      `--lib installation_candidate_live_wsl_inspection -- --ignored --exact
      tests::installation_candidate_live_wsl_inspection --nocapture` passed
      through the production async handler and selected Ubuntu-24.04 Node.
      Its exclusive fixture's contents/bytes/link were checked and removed.
- [x] The opt-in `isolated_profile_enforces_command_boundaries` passed with
      a fresh compile-time profile, including inspection refusal before
      clearing Node guard settings. Its exact profile files and empty
      directories were verified and removed. No desktop GUI was launched.
- [x] Final browser asset `index-DYpUngT-.js` / `index-DpUxGQER.css` with
      synthetic IPC verifies named paths, Enter, missing/private/stale
      responses, pending disable, actual distribution DTO and unchanged-WSL
      draft preservation. Actual 1000x700/800x600/400x300 long-path table
      widths are 699/499/337px without table/document overflow; form/table
      screenshots inspected. Existing closed Models controls at actual
      800x600 retain the first totals-row bottom at 594.3125px.
- [x] Final normal 0.2.11 MSI: 6025216 bytes,
      SHA256 `13329D4C533C2A13D809C3FD4C92651CBFB6C144F9F39523EDFC0C8D45678013`;
      NSIS: 3594052 bytes,
      SHA256 `4AD5E424404108BCC7DEB784F5D89D13D6D3BD8E91CC4F784CAFBE4150C19690`.
      CycloneDX 1.6: JavaScript 183/Rust 443 components. Supersedes the
      historical ranking-only packages below.
- [x] Failed Node-side-effect fixture was inspected, generated eval/bytecode
      identities and hashes checked, then five exact files and empty
      directories removed without recursion. Preview stopped; protected
      Git configuration/index/HEAD and 12 staged files remain unchanged.
- [ ] Candidate activation/provider/CLI integration, native Linux,
      packaged native IPC, signed source and exact candidate/release checks.
      A read-only inspected candidate is not an active installation,
      connection or whole-GUI delivery.

## Model ranking source verification

- [x] Seven missing-form/parser reds and native missing-handler/guard reds
      preceded implementation. Later browser `1e` bad-input and ambiguous
      equal-name model choices reproduced red and gained targeted corrections.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm checks` passed
      100 frontend/34 Node, lint, three SBOM tests, types/build,
      46 Rust (two ignored), standalone Cargo/SBOM and normal MSI/NSIS.
      After numeric validity changes, 101 frontend/lint/types/build and
      normal packaging passed. The final identifier-label refinement passed
      101 frontend tests, lint, types/build and normal MSI/NSIS packaging.
- [x] The documented guarded SDK helper verifies actual 13.20.6 search
      (66 rows, including non-vision models), no-results text, recommendation
      `llama4:latest` score 164 and a recommended provider despite penalizing
      all providers. No inherited credentials or provider calls.
- [x] Synthetic current browser verifies effective preference DTOs, Enter,
      paging/details, multi-provider preferences, alternatives, pending
      disable, private/stale context refusal, and native number validity.
      At 800x600 all four closed controls remain in one row and the first
      statistics row ends at 594.3125px. Ranking tables/document have no
      overflow at 1000/800/400 widths; 400 is an effective viewport, not zoom.
- [x] Final assets `index-CDgRcG9s.js` / `index-C6FF-Ukx.css` verified with
      synthetic IPC. Actual DOM viewports 1000x700, 800x600 and 400x300
      have ranking/detail widths 699, 499 and 337px with no table/document
      overflow; all 25 equal-name choices are distinct and reachable,
      including page three and recommendation alternatives. Final numeric
      `1e` has `badInput=true` and zero IPC calls. Both forms disable pending
      controls and reject private/stale output after context changes.
      Rendered 800px preference form and small recommendation results inspected.
- [x] Final normal 0.2.11 MSI: 5984256 bytes,
      SHA256 `CC36B02A93DE6400E1A852F4DB12030D8564BA98008EB3CE9F608A918AC767CD`;
      NSIS: 3563627 bytes,
      SHA256 `B6BA336EA644FF22E7188B832FFDCA7F85D104274105D4A2970BACFE932EF4B2`.
      CycloneDX 1.6 inventories contain 183 JavaScript and 443 Rust components.
      The exact failed statistics fixture's eight ordinary files were
      inspected and removed without recursive cleanup or touching Git fixtures.
- [ ] Signed source/candidate, packaged native GUI, native Linux and WSL
      ranking workflows. Source evidence does not close whole-GUI delivery.

## Delivery handoff preservation

- [x] Two red resume/handoff regressions became green in this checkout;
      `node --test scripts/git-hooks/isolation.check.mjs` passed nine cases,
      retaining nested metadata and synthetic Git configuration/index bytes.
- [x] Normal source checks passed 76 frontend/34 Node tests, lint,
      TypeScript/production build with both SBOMs and 40 Rust tests
      (three ignored). This is working-source evidence, not a signed candidate.
- [ ] Sign the coherent fix and validate the committed candidate; source
      tests alone do not certify integration or delivery.

## Structured configuration inspection

- [x] Five red GUI regressions became green; the full suite verifies
      dotenv/JSON/YAML tables, masking, source/draft labels, independent
      imports, pagination and latest-selection handling.
- [x] Current production asset `index-DUEntKLb.js` verified in a fresh browser
      page with synthetic IPC: JSON and imported dotenv/YAML, confirmed
      reveal, masking reset and declined raw viewing. No horizontal overflow
      at 800x600, 1000x700 or 400x300 (200%-equivalent effective viewport);
      screenshots inspected. This is not actual native IPC or browser zoom.
- [ ] Verify signed commits and combined candidate; existing-file editing,
      actual native IPC and release certification remain separate gates.

## Model statistics and Windows containment source ports

- [x] Two GUI statistics regressions reproduced red before implementation;
      dedicated JSON tables preserve Models, selected context and stale/error
      handling without `run_cli`. Five parser cases cover valid and malformed
      shapes, nonfinite/negative values, null rates and secret-safe errors.
- [x] The final asynchronous native statistics handler passes its real
      executable fixture for arguments, cwd, version refusal, nonzero exit
      and invalid UTF-8 in the combined Rust suite.
- [x] Actual installed SDK 13.20.6 `models stats --format json` parsed through
      the current TypeScript adapter in an isolated child: 66 models,
      40 providers, 5 deprecated; 40 provider, 4 category and 7 capability
      breakdowns. Only essential Windows variables were inherited, profiles
      and npm paths were redirected, and outbound denial was tested first.
      Verification command: `node C:\Users\cthed\.copilot\session-state\d578d76b-295d-4b00-be4c-f6a744898d57\files\model-statistics-sdk-check.mjs`.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm checks` passed:
      83 frontend/34 Node, lint, three SBOM tests, types/build,
      45 Rust (two opt-in ignored), standalone Cargo/SBOM and debug MSI/NSIS.
      After the small statistics layout refinement, all 83 frontend tests,
      lint and normal Tauri debug packaging passed again.
- [x] Fresh final browser asset `index-De-1xQlD.js` verified with synthetic
      IPC: five tables, null-rate Unavailable, loading disable, selected cwd,
      context reset, malformed-output privacy, stale-response refusal and
      keyboard focus. At 800x600 the first totals row begins at 511px; all
      tables and the document have no horizontal overflow at 800x600,
      1000x700 and 400x300. The latter is an effective viewport, not actual
      browser zoom; screenshots inspected.
- [x] Final debug MSI is 5935104 bytes, NSIS 3529747 bytes. Both build SBOMs
      parse as CycloneDX 1.6: JavaScript 183, Rust 443 components.
- [ ] Signature trust, exact candidate validation, packaged native UI
      and required Linux/WSL evidence remain open. The native-profile lot was
      committed separately as 3c1b93ad.

## Model resolution and current combined source

- [x] Two missing-form GUI cases failed before implementation. The selector,
      name/alias form and 15-row SDK detail table pass context/version reset,
      stale responses, invalid output and empty-input clearing tests.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm test` passed
      88 frontend/34 Node tests; the corresponding `pnpm lint` passed without
      warnings. `cargo test --offline --manifest-path src-tauri\Cargo.toml
      --locked` passed 45 tests with two opt-in cases ignored. The executable
      fixture checks single-argument aliases, cwd, rejected input, versions,
      nonzero exits and invalid UTF-8 without disclosing stderr.
- [x] The guarded SDK command documented above also verifies actual 13.20.6
      resolution of `fastest` to `gpt-4o-mini` / `openai`, parsed by the current
      TypeScript adapter. This is not packaged Tauri transport evidence.
- [x] Current production asset `index-BQUqleo-.js` verified with synthetic
      browser IPC: registry selection, alias Enter submission, 15 detail
      rows, exact displayed rates, pending disable, context reset and private
      malformed/stale-output refusal without `run_cli`. Keyboard Enter
      toggles the disclosure with visible focus. No document/detail-table
      horizontal overflow at 1000x700, 800x600 or 400x300; screenshots inspected.
      At 800x600 with empty cwd and details collapsed, the first statistics
      row ends at 594.3125px. Effective viewport testing is not browser zoom.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm exec tauri build --debug
      -- --locked` passed after the final context-key refinement, with the
      native test profile unset and session Syft supplied. Current MSI:
      5943296 bytes, SHA256
      `247A0C8B2EA130FE46D1148E10E2166675D417384FAE40B9105C4A0758D5A116`;
      NSIS: 3536442 bytes, SHA256
      `5E57D5283D0C139607E3C9FBA2D7EE3A7A4EFECAFBE982BFD400640DF05C1737`.
      Both SBOMs are CycloneDX 1.6, JavaScript 183/Rust 443 components.
      These supersede the earlier statistics-only package sizes.
- [x] Portable static matrix validates as JSON with 164 records: 162 public,
      two hidden; one grouped provider record expands to 270 public paths.
      Public source classifications are two tested, six partial, 149
      Execute-only and five deliberately unavailable. No machine/session
      paths or whole-GUI completion percentage are included.
- [ ] Signed commits, exact candidates, actual packaged native workflows,
      Linux/WSL and safe existing-file editing remain mandatory open gates.

## Model comparison source

- [x] Four red cases reproduced the missing form and comparison parser;
      29 focused model/parser/UI tests pass after implementation. Existing
      context-reset regression caught duplicate sibling keys; distinct
      operation keys restore resolution and comparison invalidation.
- [x] The extended native executable fixture verifies trimmed references as
      distinct arguments, caller-argument refusal, single/two-model results,
      dropped references, malformed JSON, versions, exit and UTF-8 errors.
      The initially misplaced comparison fixture branch was corrected;
      the precisely identified failed fixture was inspected and removed.
- [x] `npm exec --yes --package=pnpm@10.34.9 -- pnpm checks` passed
      92 frontend/34 Node tests, lint, three SBOM regressions, types/build,
      45 Rust tests (two opt-in ignored), standalone Cargo/SBOM and MSI/NSIS.
      Final compact-control and membership refinements then passed all
      92 frontend tests, lint, actual guarded SDK adapter and normal Tauri
      debug packaging again. Those historical candidate checks cover HEAD
      0.2.10, not the then-uncommitted working source.
- [x] The guarded SDK command above now parses actual 13.20.6
      `models compare fastest gpt-4o --format json` through the current adapter:
      two returned models, eight capability groups, six performance groups.
      An unresolved reference is dropped upstream but rejected by the adapter.
- [x] Final browser asset `index-C4qd24hZ.js` verifies registry selection,
      alias Enter/add/remove, five tables for two models with 15 detail rows
      each, partial refusal, empty-selection refusal, pending disable,
      context reset, malformed-output privacy, late-result refusal and
      keyboard disclosure/focus. No document/comparison-table overflow at
      1000x700, 800x600 or 400x300; screenshots inspected. With empty cwd and
      collapsed metadata controls at 800x600, the first statistics row ends
      at 594.3125px. These are synthetic IPC and effective viewports, not
      native GUI or actual zoom.
- [x] Current normal 0.2.11 MSI: 5955584 bytes, SHA256
      `53188BF8F44FE6E6D69AFC94778315E9417BCBF1D867325282E24CD6DAC4FE59`;
      NSIS: 3546287 bytes, SHA256
      `C3E3238CA7024840F38C17D483377C3057A932989B062B29F9ACF9DEB088EB8B`.
      Both SBOMs remain CycloneDX 1.6, JavaScript 183/Rust 443 components.
      These supersede the previous resolution-only packages.
- [ ] Signed source/candidate, packaged native/Linux/WSL verification and
      all remaining GUI workflows remain open.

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

The earlier ignored Windows descendant-cancellation limitation is superseded
for native Windows generic commands. Both cancellation and normal-root-exit
regressions failed in the current checkout before the containment port:
descendants survived and retained pipes. After the port,
`cargo test --offline --manifest-path src-tauri\Cargo.toml --locked`
passed 45 tests with two explicit opt-in cases ignored. Both real process-tree
regressions preserve unrelated sentinels and verify pipe completion, and two
injected cleanup failures verify that failed termination does not wait on a
live child and that a fallback wait failure remains visible.
The asynchronous statistics command's executable/context/version/UTF-8
fixture passed in that same suite. This is source-level native Windows
evidence, not packaged UI, Linux/WSL ownership, service lifecycle or a signed
candidate certification.

NeuroLink 13.20.2 token-store locking is best-effort and can proceed unlocked.
The isolated sequential account tests do not establish safety against concurrent
CLI or proxy writers.

An isolated Linux reproduction of read-then-rename lost concurrent updates.
Native saves are blocked on all platforms; the Linux-specific no-modification
test still needs execution on Linux.

