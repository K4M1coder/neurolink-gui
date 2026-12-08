# Desktop-shell bounded inventory removal

## Project MCP file discovery

Extend the existing native and WSL project-file candidate lists with the
canonical MCP filename. Reuse the current Configuration file picker; keep
declaration inspection and MCP runtime operations outside this change.

## Declared MCP configuration table

Extend the existing JSON inspection result with optional MCP declaration
metadata. Reuse its parsed root and `projectFields` instead of parsing again
or importing SDK code. Canonical `.mcp-config.json` without an object map
gets an explicit declaration error while retaining generic fields.
Preserve invalid server structures and unknown fields without SDK-validity
claims. Add table/search/paging/selection within ConfigurationInspector;
use its existing reveal gate and the App's keyed source reset. No new IPC,
navigation, persistence, defaults or transport inference.

## Read-only token-store snapshot

The remaining WSL boundary check uses the existing selected distribution and
Node, not a new SDK installation. An opt-in Rust test exercises the actual
async command with an owned temporary declarative package and explicit
synthetic files encoded using the runtime HOME returned by the production
helper. Snapshot bytes/entries/permissions around successful, missing and
corrupt reads; include a genuine large legacy projection. Cleanup only the
exclusive fixture after success, preserve it on failure. This verifies the
native Rust/WSL reader, not the packaged frontend IPC or actual authentication.

Keep configuration-store decoding/read access separate from desktop-shell
presentation. Reuse canonical installation verification, asynchronous workers,
private failures and selected-runtime construction. The native worker uses only
Node built-ins for bounded ordinary-file reading, runtime home and the observed
SHA-256/XOR codecs; it never imports the SDK or invokes its entry point.
Preserve the same runtime home for the codec, including WSL, without inheriting
Node preload/coverage/cache or provider credentials. Validate a typed
`{ installation: six-field target, file: absolute path or null }` request;
ignore no fields and permit no arbitrary argument overrides.

Response: found `{ status, path, schemaVersion: "2.0", encoding, rows }`, or
missing `{ status, path }`. Encoding is `plain-json`, `utf8-obfuscation` or
`legacy-obfuscation`; rows contain only `key`, `hasAccessToken`, nullable
`disabled` and nullable finite `expiresAt`. Generic errors do not include paths,
tokens or raw stdout. Profile guard must reject before any inspection/home/file
access. Verify default and explicit files against isolated synthetic homes,
not actual user credential stores.

Bound projected stdout to 13 MiB, not the file's 8 MiB: legacy base64 can
decode to 6 MiB of Latin-1 JSON whose keys expand to 12 MiB of UTF-8.
The remaining MiB covers row/source envelopes. A valid synthetic legacy
projection actually exceeds 9 MiB; path/key bounds use 8192 UTF-16 units,
with matching frontend/native whitespace, NUL and duplicate-key rejection.

Prepare strict frontend parsing/tests independently; mount only after the
native source contract is reviewed/ported. Replace unsafe dedicated SDK account
listing, not add another fake inventory. Version/source/path/runtime changes
invalidate snapshots, and tables describe stored metadata, never live validity.
Acceptance commands include focused Node/Rust/UI tests, normal source checks,
rendered validation when a permitted UI route is available and normal
packages/SBOMs. Signer and native/UI consent gates remain unchanged.

## Dedicated basic text generation

Extend registry identities with validated optional category metadata so a text
model can be selected from the observed runtime, not a hardcoded provider list.
Add a narrow generation argument/result module and a dedicated form. Bind it
to the existing mandatory selected execution context and owned process gate.
Extend the shared invocation with optional surface/output/success callbacks;
validate collected stdout before recording success, without duplicating
session, cancellation or listener management.
Keep the form mounted while navigating, keyed by runtime/cwd/installation to
discard stale results. Only named text controls and quiet JSON output are
included; no SDK/network actions in automated tests.

1. Keep the existing NeuroLink discovery adapters and their runtime context;
   remove local-note navigation, rendering and mutation paths from the shell.
2. Do not initialize, migrate, rewrite or remove the historical inventory
   storage key. Keep activity-log storage independent.
3. Keep installation, configuration viewing, logs and the advanced runner.
   Disable configuration saves in the form for every runtime and explain
   the Linux concurrent-write limitation.
4. Verify with synthetic browser storage and mocked IPC, including discovery,
   log clearing and a loaded Linux configuration; then run the frontend,
   build and Rust checks and inspect a browser preview without real data.

## Selected provider catalogue

Reuse the preserved provider contract parser and canonical installation DTO.
Acquire only the fingerprinted declarative snapshot in the selected runtime;
SDK enumeration remains a separately guarded verification step, not a
production import. The main DTO has six fields and does not expose a manifest
field. Parse the typed source marker and complete metadata before rendering
any response. Keep catalogue selection separate from CLI execution and
configuration writes; reuse inventory tables for searchable identities and
details. Candidate changes invalidate pending results.

## Selected canonical CLI context

Keep the existing six-field installation DTO and declarative inspection
module. Add an asynchronous read-only execution-target verification command
and an optional typed installation context to CLI requests. Central command
construction must revalidate that context after adapters construct their
registered arguments, then launch canonical Node with canonical CLI entry
first. Do not prepend the entry in the frontend: provider/model/version
adapters replace arguments and would otherwise discard it.

Keep legacy requests unchanged when no selected context is requested. Reject
selected context plus executable override or mismatched distribution; never
resolve another global CLI after selected-target verification fails. Execute
inspection off the desktop thread and retain the native-profile guard.
Use existing command/process fixtures for red/green tests; no live SDK,
provider network, shared configuration, lifecycle or signing work.
Reserve the known session before asynchronous preparation. Cancellation and
the preparation-to-running transition must be serialized so an accepted
cancellation cannot be followed by startup; remove reservations on every
failure or dropped future. Do not hold shared registry locks during slow
verification. New Node CLI fixtures run in an environment-cleared test child
with exclusively owned storage, not the shared test-parent environment.

The subsequent frontend lot must explicitly activate a verified candidate,
strip outcome-only status fields from the six-field execution DTO, propagate
it consistently and reset keyed results. After selection invalidation, remain
in selected-but-unavailable mode until explicit activation or an explicit
switch to the detected CLI. Global npm maintenance and independent file
inspection must not masquerade as selected-package operations.

## Preserving resumable delivery state

Preserve existing JSON fields before applying the adapter's standard defaults
and current Git metadata in both resume/handoff paths. Reuse the synthetic
repository sentinel tests: clear inherited Git configuration and disable
optional Git index refresh in the test subprocess; compare config/index bytes
afterward. No new state schema, migration or storage abstraction is needed.

## Structured configuration inspection

Reuse the prepared configuration-inspection component and its parsers in
the main application. Keep file inspection distinct from effective values
and imported/draft text. Preserve original decoded text for confirmed raw
view/export; do not serialize it through a display parser. Reset disclosure
on source and context changes and reject stale asynchronous selections.
This port must preserve the staged native-profile snapshot and does not
enable the unsafe existing-file writer.

## Native Windows generic command containment

Port only the reviewed Windows job primitive from the isolated runtime lot,
not its experimental owned-service or mock packaging wiring. Start suspended,
assign a kill-on-close job and resume the initial thread through ToolHelp.
Store the job beside its child in the execution registry; terminate and release
it on root completion before joining stdout/stderr readers. Cancellation is
idempotent; a drained terminal entry has nothing left to cancel. Failed startup
termination uses a root fallback and a bounded wait only after a successful
termination request, reporting every cleanup failure. Preserve Unix child
execution and keep Linux/WSL ownership verification open.

## Model resolution metadata

Reuse the proven version-checked model JSON capture for statistics and
resolution, constructing only registered arguments in the backend. Keep a
small dedicated disclosure/form/table in the Models surface; reset its draft
and result by context/version identity and invalidate pending work on unmount.
Parse the exact SDK display schema, preserving formatted rates/limits while
reporting optional missing fields as not returned. Share the identity parser
with the model list and make malformed JSON errors source-safe. Do not expose
the registered-but-unused fuzzy flag as a working control.

## Next model comparison contract

The 13.20.6 package `dist/models/modelResolver.js:111-167,468-491`
resolves each input, drops null results and formats `{models, summary}`.
The summary contains capability/count/membership rows, pricing and context
extreme identifiers, and performance membership groups. Reuse version-checked
JSON capture and model-detail parsing; require the returned model count to
match the submitted reference count and summary identifiers to belong to the
returned models. Preserve single-model and duplicate-reference SDK behavior.
Write red selector/form, partial-result, malformed-output and context tests
before implementation; retain native/cross-platform delivery gates.

## Model ranking forms

Use the same selected-context 13.20.6 capture for `models search` and `models
best`, with explicit typed preference DTOs and constructed arguments.
`dist/cli/commands/models.js:413-575` maps search keywords to one capability,
does not map the registered conversation search choice, and never reads the
best fast flag. `dist/models/modelResolver.js:245-427` ranks rather than
strictly filtering capability, cost, context, quality and provider preferences.
Validate positive finite cost thresholds and positive integral context counts;
zero is ignored upstream and must not masquerade as a working preference.
Parse search display models plus scores/reasons and recommendation models,
score, reasoning and alternatives. Preserve scores above 100 and recognize
only the exact known no-results text (optional CLI colors). Share existing
color stripping and model-detail rendering, not a generic command editor.
Use compact, accessible model-operation disclosures before the registry table
and keep the first statistics row visible at the existing 800x600 check.

## Canonical installation candidate port

Port only the reviewed read-only discovery/probe modules. Add a typed async
Tauri command using the existing blocking-work pattern; refuse the isolated
native profile before spawning Node. Reject unknown selection fields.
Keep host path checks separate from POSIX paths belonging to selected WSL;
construct arguments without a shell and sanitize probe failures.
Use only essential host environment variables and `/usr/bin/env -i` in WSL
so Node coverage/cache/warning settings cannot add filesystem side effects.

Add a small Installation form/table using existing visual patterns. Keep
candidate inspection separate from active CLI/provider selection, with no
automatic SDK execution, credentials or filesystem mutation. Clear results
on path edits; key the component by runtime/distribution and invalidate
pending responses on unmount. Test native command behavior and GUI contracts
before claiming this source port verified. Existing signed staging remains
unchanged; Linux/WSL and downstream candidate activation remain explicit.

## Git isolation failure-path repair

Protect the synthetic repository's config and index with a final comparison
around child execution, including failed execution. Reuse the sentinel setup
for the existing inherited-variable cases. Add regressions that deliberately
modify only synthetic config or index before a failing child exits. Preserve
unexpected differences and report their path; clean up only verified fixtures.
Do not change the shared index, Git configuration, signing or real hooks.

## Environment inspection reliability

Preserve successful version results while returning explicit per-probe issues
for launch, exit, empty-output and decoding failures. Show failed probes as
unknown in Installation, with redacted issue details and existing retry control.
Decode WSL distribution output as UTF-16LE when indicated, otherwise strict
UTF-8. Verify failures with synthetic child processes and synthetic IPC before
enabling any installation action.
Keep the advanced command selector confined to Execute and verify its absence
from Installation, Configuration and all resource management screens.

## OpenAI new-configuration lot

1. Verify installed 13.20.6 dotenv and proxy contracts without real data or
   provider network. Record effective-source and environment precedence.
2. Before implementation, add focused failing tests for new-file creation,
   collisions, permission safety, invalid inputs, imported data and UI.
3. Implement a dedicated create-only backend and form, keeping existing writes
   blocked. Reject unsupported platforms rather than weakening secrecy or
   no-overwrite guarantees.
4. Verify real CLI readback in clean, isolated processes; run UI, Rust, lint
   and build tests and inspect a mock rendering. Record platform limitations.

A Windows synthetic prototype established private ACL creation and exclusive
hardlink collision refusal, but path-based publication is unsafe: replacing
an ancestor junction redirected the hardlink even while the temporary file
was held exclusively. Opening that junction without delete sharing also did
not prevent removal in the reproduction. Resolve path identity without
relying on those assumptions before exposing the creation operation.
An isolated NT handle-relative hardlink prototype instead linked the original
file into the opened directory despite junction substitution. This is a
candidate mechanism, not proof of complete path or permission safety.
The Windows implementation uses handle-relative traversal, rejects reparse
points and unsupported volumes, creates a protected owner-and-system ACL,
and publishes without replacement. Synthetic tests also cover access denial,
concurrent creation and junction collisions. A separate synthetic conversion
probe observed NT refusing a relative create after the opened directory was
converted to a junction.

## Native test isolation

Use a compile-time test root only for Windows debug builds. Establish an owned
marker and verified bootstrap files before changing process state. Retain only
essential Windows environment variables and PATH, then redirect all profile,
npm and temporary inputs and block Node outbound connections. Set Tauri's
supported application-directory override before opening its window. Keep normal
builds unchanged, reject WSL and out-of-root configuration requests in test
mode, and leave native launch/form submission blocked without specific approval.
