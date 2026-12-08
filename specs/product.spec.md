# NeuroLink GUI product specification

## Purpose and source of truth

Configuration discovery includes an existing project `.mcp-config.json` in
the selected native or WSL working directory, alongside existing candidates.
Discovery lists paths only; it does not execute file contents or imply trust.

Agent resume and handoff must preserve all recorded non-secret acceptance
criteria, domain/owner, dependency-ordered work, verification and source-lot
metadata, including fields unknown to the adapter. Existing adapter defaults
remain in effect while Git branch, changed-file status, timestamp and an
explicit handoff summary are refreshed. Both actions retain nested metadata.

### Application commit versions

All four application-version locations (package manifest, Tauri configuration,
Cargo package manifest, and the `app` entry in Cargo.lock) must be numeric and
match. An ordinary commit increments patch `z` by exactly one; major
implementation commits also increment `y` by one, and `x` changes require
explicit owner authorization. A real two-parent merge candidate instead
retains the source/second parent's exact matching four-file version only when
that numeric version is strictly greater than the target/first parent's
matching version. This supports independently versioned source history such
as target `0.1.0` and source `0.3.3`; it does not permit equal/older source
versions or mixed versions, authorize a major change, relax branch/history
rules, or bypass signature and exact-tree validation.

Acceptance is observable in the governance suite: a signed candidate with
multiple ordinary versioned source commits from `0.1.0` to `0.3.3` passes
against target `0.1.0`; equal and lower versions, mixed or malformed versions,
candidate/source mismatches, unauthorized `x` changes, zero-parent and
octopus candidates fail; numeric `0.10.12 > 0.9.10` is recognized; and
ordinary one-parent increment and major authorization tests remain unchanged.

NeuroLink GUI is a Windows and Linux desktop client for a selected local
NeuroLink installation, including selected WSL distributions. The installed
CLI and its documented configuration files are authoritative. Browser-local
records are not NeuroLink resources and must not be presented as such.

The GUI discovers capabilities for the selected runtime and version. It
offers resource lists, forms and actions only where the corresponding
NeuroLink contract is verified; unsupported operations are explicitly
unavailable. The advanced command runner is not a substitute for supported
management workflows.

## Command-free completion target

The primary interface must not require entering a command, arguments or raw
configuration text. Installation and update, starting and stopping an owned
NeuroLink instance, restarting after a confirmed stop, configuration import,
structured editing and applying supported provider settings must be available
through named controls and forms. An advanced runner is optional, not the
completion criterion.
Advanced command selectors belong only to Execute, not primary management
screens.

Only instances owned by the GUI may be stopped or restarted. The interface
must distinguish a server from a proxy and unknown outcomes from success.
Provider and harness compatibility must be verified for the selected version.
Harness connection previews must identify the client and configuration target,
show proposed changes without revealing secrets, and require confirmation.
Effective configuration must identify provenance and precedence; parts that
cannot be determined must be marked unknown, not presented as complete.

Historical safety restrictions are interim delivery blockers, not a successful
implementation of editing. Completion requires isolated read-back, failure and
restart tests demonstrating that changes affect the selected NeuroLink target
without damaging existing data or unrelated processes.

## Observed CLI capabilities

### Basic text generation

Provide a dedicated Generate surface for the observed 13.20.6 `generate`
contract, without entering commands, arguments or configuration JSON.
Require an explicitly activated canonical installation and a loaded registry
text model; show its provider rather than inventing a connection status.
Named controls cover prompt, optional system instructions, temperature and
maximum output tokens. Preserve prompt text, including newlines and
option-looking content, as a single argument value. Reject empty prompts,
invalid numbers and more than 8 KiB of combined UTF-8 prompt/system input
before any request or confirmation; this is a GUI transport limit.

Confirm provider access, possible charges and initialization of configured
integrations before starting. Request quiet JSON text output with tools and
internal provider/model fallback disabled; do not request output files, media,
agents or analytics. These options do not certify that SDK initialization has
no other configured effects.

Use the existing owned CLI session, output delivery and cancellation protocol.
Render only validated generated content and SDK-reported provider/model fields,
not diagnostic stdout, stderr or arbitrary response metadata. Bound collected
stdout to 8 MiB and report overflow, invalid JSON, empty content, nonzero exit,
delivery failure and cancellation distinctly; no invalid result becomes a
success. Do not log prompt/system instructions, output or raw errors.
Keep drafts/results across navigation during a request, reset on execution
context changes and prevent changing context while its process runs.
Synthetic tests must prove confirmation refusal, exact selected request,
malformed/private errors, cancellation, navigation and context invalidation.
Media, attachments, agents, streaming and remaining generation options are
separate incomplete workflows, not certified by this basic text form.

### Selected provider catalogue

The Providers interface must show the selected inspected installation's
verified declarative provider catalogue, not treat the setup command's small
list as complete or infer configured connections. Accept only the observed
13.20.6 source snapshot. Reading contracts must not import SDK modules,
instantiate providers, create profiles or execute the CLI.

Show searchable provider identities, aliases, protocol, credential-field
names and declared environment requirements, including alternatives that
must be supplied together. These are metadata, not credential values,
authentication guarantees or tested connections. Keep execution context and
configuration writes separate. Reject malformed, private and mismatched
installation responses with fixed errors; discard pending results when the
candidate changes. First write failing parser and interface cases.
The inspected canonical paths persist across Installation/Providers navigation
and are used directly for catalogue acquisition, without a global CLI fallback.
Changes to either inspected path or the selected distribution clear the target.
Record catalogue verification results using generic activity messages.

### Explicit selected CLI execution

Inspection and catalogue loading must remain read-only. A separate named
activation control must revalidate the six-field candidate before using it
for CLI actions. Activation itself must not import the SDK or run the CLI.
Existing detected-CLI behavior may remain explicitly identified until the
user selects an installation; invalidating a selected installation must
disable its CLI actions, never silently return to the detected CLI.

Every CLI adapter, including help discovery, providers, models, version
guards and the advanced runner, must use the selected canonical Node and
entry as separate arguments. Revalidate runtime, paths, entry, package name
and observed supported version before execution. Reject changed candidates,
mixed runtime/distribution or caller executable overrides with fixed private
errors. Preserve cwd, arguments, output delivery and cancellation behavior.
Potentially initializing or billable commands still require user action.
Cancellation accepted while a known session is preparing must prevent CLI
startup. Unknown sessions must not allocate cancellation state; preparation
failure, dropped requests and terminal completion must leave no reservations.

Test missing/malformed/context-changed candidates, forced adapter arguments
retaining the CLI entry, paths containing spaces, shell-looking arguments,
version checks using the same target, and profile refusal before any Node
guard can be removed. Slow revalidation must not block the desktop thread.
Synthetic executable fixtures do not certify native Linux/WSL or real SDK
execution. This integration does not enable unsafe configuration saves,
provider persistence, npm target updates or owned server lifecycle.

### Read-only installation candidate inspection

Installation must offer named Node executable and NeuroLink package-directory
fields for the host runtime or explicitly selected WSL distribution. Inspect
only that candidate through a typed asynchronous command, without importing
the SDK, running its CLI entry or testing any provider. Show canonical Node,
package and entry paths, package identity, version and runtime in a table.
Distinguish missing, unsupported and failed inspections from a found candidate.
Choose a trusted Node executable: path inspection is not executable-signature
verification.
Inherited Node preload, coverage, compile-cache and redirected-warning
settings must not execute hooks or create files during this read-only probe.

Inspection alone does not activate the CLI execution target.
Label that boundary explicitly and keep activation a separate action;
neither a version string nor discovery proves compatibility or connection.
Changing runtime, distribution or either path clears the candidate, and
responses from older contexts must not appear. Unknown/malformed responses
must show a fixed error, not their private fragments. The isolated native
verification profile must refuse this new entry point rather than letting it
strip the profile's Node network guard.

Acceptance tests must first fail for absent native inspection and GUI fields:
valid scoped metadata without CLI execution, missing/malformed/wrong manifest
and escaping entry, constructed WSL arguments, pending controls, stale
context/path clearing, and private-response masking. Native Linux and
packaged IPC certification remain mandatory separate delivery gates.

The installed 13.20.6 parser graph has been statically inventoried in
[the portable operation matrix](public-operation-matrix.json):
162 public registration/default records and two hidden internal records.
Expanding one grouped dynamic setup-provider selector produces 270 public
paths, not 270 independently verified capabilities. The static inventory
does not certify provider dispatch, option/action behavior, SDK-only APIs,
selected-runtime compatibility or working GUI coverage. All remain explicit
verification requirements; Execute-only access does not close a GUI workflow.

Model resolution must be available through a named form: choose a loaded
registry model or enter its name/alias, then inspect the SDK's returned
identifier, name, provider, description, category, capabilities, listed
input/output pricing, performance, context/output limits, aliases and optional
release date in a read-only table. It is metadata, not a connection or billing
test. Verify 13.20.6 in the selected executable/cwd/distribution before
resolution. Invalid input/output, failed versions/exits and stale context
responses must not publish successful details or sensitive source fragments.

Model comparison must accept one or more selected registry references and
display returned model details and capability, performance, price and context
summaries without Execute. In 13.20.6, unresolved references are silently
discarded when at least one reference resolves. The GUI must reject incomplete
responses rather than report a successful comparison of a smaller selection.
Price extremes mean listed input plus output rates, not billed usage.

Model search and recommendation must use named forms and structured SDK
ranking tables/details. Search criteria are scoring preferences, not strict
filters: matching capabilities, use cases, costs, contexts and performance
increase or decrease scores. Do not offer arbitrary model-name search or the
unmapped search conversation choice as working SDK controls. Recognize the
13.20.6 no-results message explicitly, never arbitrary output as an empty list.
Recommendation preferences are also scores/penalties, not enforced provider
exclusions or capability guarantees; scores may exceed 100. Hide the unused
best-command fast flag. Retain SDK explanations as attributed, unverified
metadata rather than billing/availability claims. Reject malformed output and
invalid thresholds, discard stale context responses, and preserve result
identifiers, match reasons, alternatives and full model details.

The following is evidence from the locally installed NeuroLink 13.20.2, not a
promise about other versions or WSL installations:

The installed package is now 13.20.6, as read from its package manifest.
The 13.20.2 observations below remain historical evidence and must be
revalidated before enabling mutations or certifying compatibility on 13.20.6.

| Resource | Observed CLI operations | Limitations |
| --- | --- | --- |
| Authentication | List accounts as JSON; login, remove, enable, disable and refresh | Login is provider-specific; no generic account editor was found. |
| Providers | List with `setup --list`; setup and status commands | Setup is interactive; generic persistent connection CRUD was not established. |
| Models | List, search, resolve, compare, stats and best | No model CRUD command was found. |
| MCP | List, add and remove servers | The observed add registers in memory; persistence across invocations was not established. |
| Configuration | Show, validate, export, init and reset | No generic set or delete command was found. Safe direct file writes require separate platform guarantees. |

Account removal, Codex login import and proxy-pool enable/disable have been
exercised against synthetic, isolated native NeuroLink stores.
NeuroLink 13.20.2 uses a best-effort token-store lock that can proceed without
a lock after a timeout or certain errors. Concurrent external writes are not
protected by the GUI's in-process action guard and may cause lost updates.
Until a protection against external concurrent writers is established,
account import, removal, enabling and disabling are unavailable in the GUI.
Current public 13.20.6 source confirms this is not only a historical risk:
`dist/auth/tokenStore.js:974-983,1006-1015,1027-1066` executes the mutation
after a no-op lock release on lock errors or its five-second timeout, and can
remove a thirty-second-old lock even when its owner is alive. The GUI must not
treat `saveTokensIf` or its own action guard as cross-process protection.
`dist/config/configManager.js:255-278` also falls back on read errors and
persists configuration with an uncoordinated direct write.
Account discovery remains available; the advanced command runner is not
covered by this restriction.
Token status must not be presented as proxy-pool status, which the observed
JSON account list does not expose. Other operations require isolated
runtime tests before their effects are exposed as verified mutations.
In NeuroLink 13.20.2, a synthetic non-interactive Anthropic API-key login
creates a pool entry whose subsequent `loadTokens` fails with `Invalid time
value` because its expiry is outside the JavaScript Date range. Do not offer
that login flow as working until this upstream behavior is resolved and
retested.

For OpenAI, an isolated native 13.20.2 test confirmed that `setup openai`
writes `OPENAI_API_KEY` and optionally `OPENAI_MODEL` to the working
directory's `.env`, and that removing those entries directly changes what a
fresh process detects. The CLI loads dotenv unless disabled and inherited
environment variables take precedence; `DOTENV_CONFIG_PATH` can redirect
reads without redirecting the setup writer. `setup openai --check` checks
presence only and can exit successfully for missing or invalid values: it is
not a connectivity or key-validity test. Editing or removing these settings
remains unavailable until safe file writes and effective-target ambiguity
are handled.

Saving existing configuration files is refused on all platforms until safe conflict
handling and platform-specific permission preservation are established.
A read followed by a rename cannot prevent a concurrent external writer
from losing its update.

### Read-only token-store inspection contract

The 13.20.6 SDK reader can rename an unreadable token store to quarantine
(`dist/auth/tokenStore.js:847-874,933-945`), so its account-list command is not
a guaranteed read-only file inspection. Replace dedicated account discovery
with a pure snapshot reader; do not import the SDK, run its CLI, refresh tokens,
quarantine files, create directories or change bytes/permissions.

- Require explicit selected 13.20.6 installation context, revalidated before
  reading. Detected/unsupported/unavailable contexts must not fall back to
  SDK account listing.
- Read the selected Node runtime's default `.neurolink/tokens.json`
  (`dist/auth/tokenStore.js:80-111`) or an explicitly supplied absolute file.
  Preserve the runtime home used for the encoding key; no user-selectable
  arbitrary key or silent alternate profile.
- Support observed schema `2.0`, plain JSON, prefixed UTF-8 obfuscation and
  legacy Latin-1/code-unit obfuscation
  (`dist/auth/tokenStore.js:903-931,1118-1159`). Obfuscation is not encryption.
  Unknown versions/invalid encodings fail privately without repair.
- Bound ordinary-file reads to 8 MiB and 4096 rows; reject unsafe file types,
  malformed entries and oversized fields, not partial or success-shaped data.
  Missing files have an explicit missing outcome, not a successful empty pool.
- Return only source path, schema/encoding and exact stored account keys,
  access-token presence, stored disabled flag and stored expiry (nullable
  when absent). Never return token values, refresh tokens, arbitrary metadata
  or inferred connection/validity/proxy status. Absent flags stay unreported.
  Expiry numbers outside the Date range remain explicit metadata.
- Show source-qualified tables with search/pagination, pending disable and
  context invalidation/stale suppression. Keep mutation controls unavailable.
- Before acceptance, test all three encodings, Unicode versus the legacy
  limitation, missing/corrupt/bounded files, private output, unchanged file
  bytes/directory entries, SDK-entry non-execution, strict IPC/context/profile
  guards and the dedicated interface. Synthetic tests do not certify native
  packaged, Linux or live WSL workflows.

### Declared MCP configuration inspection

NeuroLink 13.20.6 reads JSON project MCP declarations from `.mcp-config.json`
or an explicit config path (`dist/mcp/projectConfigTrust.js:129-161,202-212`).
Its loader can execute commands and connect to URLs
(`dist/mcp/externalServerManager.js:312-390`); file inspection must not do so.

- In the existing Configuration surface, recognize JSON `mcpServers` objects
  and the canonical filename. Show exact server names in a searchable,
  paginated table with selectable declaration details.
  Discover the canonical project file alongside existing dotenv/config files
  on native Windows/Linux and selected WSL.
- Preserve all declared fields, including unknown fields, argument arrays,
  environment references and headers. Reuse the existing field projection;
  do not expand references, infer transports/defaults or claim valid,
  trusted, connected or running servers.
- Mask all values until the existing explicit reveal confirmation is accepted.
  Search names and field names/types, never hidden values. Render names and
  values as text, not markup.
- Missing/non-object `mcpServers` in the canonical JSON file is an explicit
  declaration error, not a healthy empty list. Keep generic file fields
  inspectable. Non-object server entries remain visible as invalid structures;
  do not silently drop them or claim SDK validation.
- Source, imported and unsaved-draft provenance remains visible. Reopening
  or changing a file resets selection, search and reveal state. No SDK,
  trust-store write, server start, connection, file write or credential save
  is performed. This does not implement runtime MCP list/add/remove.
- Acceptance: focused parser and App tests for literal names, private values,
  malformed/empty declarations, search/paging/details and reopening; existing
  configuration regression tests; lint/types/build/packages with SBOMs.
  Permitted rendered checks and native certification remain separate evidence.

## User-visible acceptance criteria

### Native Windows execution ownership

- Start each generic CLI child suspended, assign its Windows job before
  resuming its initial thread, and retain ownership for the execution.
- Cancellation terminates that owned tree, including descendants holding
  stdout/stderr; repeated cancellation is idempotent and unrelated processes
  remain alive.
- A normal root exit also ends its execution-owned descendants before pipe
  readers are joined. Detached services need the dedicated owned-runtime
  lifecycle, not an indefinitely retained generic command.
- Startup failure cleanup must be bounded and report unconfirmed termination;
  never wait indefinitely on a suspended child after termination failure.
- This guarantee is Windows-native only; Linux and WSL descendant ownership
  remains a separate verification requirement.

### Model registry statistics

- Registry stats displays NeuroLink's JSON totals, provider/category/capability
  breakdowns and pricing in tables, not in the advanced process-output pane.
- The backend verifies version 13.20.6 in the selected executable/runtime and
  working directory before invoking `models stats --format json`. Unsupported
  versions, failures and malformed output are explicit errors.
- Responses from an older selection cannot appear after context changes.
- Pricing is the SDK's sum of listed input/output rates per 1K tokens, not
  billed usage or a connection test. The SDK's `free` count means zero listed
  input rate only. Missing numeric pricing is shown unavailable, never zero.

### Structured configuration inspection

- Opening a supported dotenv, JSON or YAML file displays a searchable field
  table with values masked, not an automatically exposed raw textarea.
- Nested and unknown fields remain inspectable; dotenv uses last-assignment
  semantics without evaluating environment interpolation. YAML references
  and cycles remain finite and explicitly identified.
- All fields remain reachable through pagination. Search uses field names
  and types, never hidden values.
- Reveal and raw viewing require confirmation and reset on source/context
  changes. Invalid syntax reports a safe error without exposing source text.
- Import works without opening a destination file; the imported filename
  determines format. Only the latest asynchronous selection publishes data.
- Source, imported and unsaved draft values are distinguished from effective
  runtime configuration. Raw export requires confirmation and preserves the
  decoded text; it does not promise original binary encoding.
- This inspection does not enable unsafe writes or certify configuration CRUD.

Git isolation verification must compare the protected repository configuration
and index even when a synthetic child process fails. Unexpected differences
must fail the check and retain the affected synthetic repository for diagnosis;
they must never cause shared worktrees or staged work to be reset.

### Bounded OpenAI creation workflow

- The user selects an explicit existing target directory and can enter or
  import OpenAI API key and optional model into a masked form. Validation
  rejects malformed, multiline and unsupported input before any write.
- Creation is supported only on native Windows fixed NTFS drives with no
  reparse points in the directory path. Linux and WSL remain unavailable.
  Import accepts only the two OpenAI entries and comments; unrelated fields
  and duplicate entries are rejected rather than silently discarded.
- Creating targets only a new `.env` in that directory. An existing file,
  directory or link at that name must be refused without modifying it or
  leaving other artifacts. Never overwrite or merge an existing file.
- Credentials must not enter activity logs, error text or command arguments.
  Secret-bearing files must be private from creation, with platform guarantees
  verified before enabling creation; unsupported environments fail closed.
- The form explains that inherited environment values, `DOTENV_CONFIG_PATH`
  and `NEUROLINK_DOTENV` can override or disable the new file and that syntax
  validation is not a provider connectivity test. Existing configuration
  save restrictions remain in place.
- Integration uses only isolated synthetic directories and credentials,
  with no provider network access. A fresh NeuroLink 13.20.6 process must
  read the generated settings on subsequent invocations, and failures,
  collisions, permissions, import and UI masking must be covered.

### Isolated native verification

A Windows debug-only build may select `NEUROLINK_GUI_TEST_PROFILE` at compile
time. Before opening a window it must isolate HOME, application storage,
temporary files, npm configuration/cache and the working directory. Inherited
provider credentials must be removed and Node outbound networking blocked.
An existing unmarked directory or changed bootstrap file must fail closed.
Explicit configuration paths must stay inside the test root; WSL is unavailable
in this mode. This is a test fixture, not an OS sandbox or a production profile
feature. Launching the native app and submitting its test form require separate
user approvals; absent approval is not passing native verification.

Required regressions: unmarked-directory preservation, owned-root reuse,
bootstrap collision refusal, out-of-root path refusal, and a child-process
check of environment, working directory and the Node network guard.

### Shared resource acceptance criteria

1. Selecting a runtime, distribution and working directory identifies the
   target of every discovery, mutation, configuration file and status.
   Results from different contexts are not mixed.
   Failed version probes must identify their failure and show unknown status,
   not claim that the software is absent. WSL distribution discovery must
   decode its UTF-16 output without inserting NUL characters into names.
2. Provider discovery displays the providers returned by that installation.
   Empty, loading, failure and unrecognized output are distinct states.
3. Supported provider connections can be configured in forms, tested by an
   explicit action and read back from NeuroLink after restart. A failed or
   unavailable test must never be shown as connected.
4. Accounts, key references, providers, connections, models and MCP resources
   show their real source. Create, edit and delete are offered only when the
   selected installation provides a verified operation; deletion requires
   confirmation. Unsupported actions explain the limitation.
5. Local account, key, provider, connection and model notes and their CRUD
   are absent from the interface. Their existing browser storage is retained
   byte-for-byte, never read, rewritten, migrated or deleted by the shell.
   Keys and connections have no dedicated inventory without verified
   discovery. Accounts, providers and models show only discovered resources
   and clearly describe unsupported operations.
6. NeuroLink configuration files are discovered and identified by type and
   target. Loading and saving preserve unknown data. Invalid edits, changed
   targets, external changes and failed writes must not destroy the original.
   Backups are recoverable and do not overwrite each other.
   The desktop form must disable saving on every runtime; Linux saves are
   unavailable because an external writer can race the final replacement.
7. Secrets are masked by default. Display or raw export requires an explicit
   warning and confirmation. Native configuration and backups may contain
   secrets; the GUI must explain this and protect access as supported by the
   platform. Secrets must not enter activity logs or their safe export.
8. A CLI process captures stdout and stderr independently, does not lose
   immediate events, supports cancellation, and reports nonzero exit status
   as failure. It passes arguments without shell interpolation. Windows
   native and WSL resolve their respective executables independently.
9. Logs provide bounded retention, filtering, search, safe export and
   confirmed clearing. No raw command arguments or sensitive output are
   persisted.
10. Main workflows are keyboard accessible, expose loading and error states,
    and remain usable in a small resizable desktop window.
11. Every supported application build produces a machine-readable SBOM for
    its JavaScript and Rust dependencies. Packaging and CI retain the SBOM
    with their build artifacts; generation failure fails the build visibly.

## Required tests before implementation

- Render with synthetic historical inventory, navigate all resource views,
  discover synthetic accounts, providers and models, and verify that no
  local notes or CRUD appear and the stored bytes remain unchanged after
  navigation and log clearing. Confirm installation, logs and Execute remain.
- In a synthetic Linux runtime, open a configuration and verify the save
  button stays disabled, explains the concurrent-write limitation and sends
  no write request.
- Fake CLI: two providers, empty result, failure, unrecognized format and
  unsupported actions; no failed action mutates inventory.
- Overlapping provider and model discoveries for the same runtime must retain
  the newest request's result and status even if an older request later
  succeeds or fails.
- Overlapping environment inspections must show only the latest result;
  a failed latest inspection clears the previous environment and displays
  unknown rather than claiming that software is absent.
- Isolated config: create, read, modify and delete supported settings; restart
  and reread; external edit conflict; invalid data; failure preserving the
  original; distinct rapid backups and runtime isolation.
- While safe concurrent writes are unavailable, configuration save requests
  must be refused without changing the original or creating a backup.
- Synthetic secrets in inputs, outputs, errors, safe exports and logs;
  explicit raw reveal/export and backup permission behavior.
- Fake process: immediate output, simultaneous large stdout/stderr, nonzero
  exit, cancellation, native/WSL executable selection and spaced arguments;
  decoding, stream-read and output-delivery failures are reported even when
  the process itself exits successfully. The command response delivers the
  terminal result without relying on a separate completion event; an IPC
  rejection is reported as an unknown outcome rather than success. Overlapping
  visible runs are rejected, early cancellation is retried until the process
  starts or finishes, and blocked input must not hold the global input map.
- Safe log export excludes free-text messages and other unvalidated metadata,
  including values persisted before the current application version.
- Confirmed log clearing removes current and legacy log stores without
  deleting unrelated data, reports partial failures, and leaves data intact
  when confirmation is declined. Sending process input clears only the
  submitted text after success and preserves text entered while sending.
- When re-enabled, account enable/disable must retain credentials, affect only
  the selected identity across separate CLI invocations and require explicit
  confirmation.
- Account mutation requests through the dedicated controls are refused before
  starting a CLI process while external concurrent writes are not protected;
  the controls explain the limitation and discovery remains available.
- UI: provider-to-connection workflow, required-field errors, destructive
  confirmation, keyboard focus and accessible status.
- Build: a clean frontend build and a Tauri package build generate valid SBOM
  artifacts covering the resolved JavaScript and Rust dependencies; failed
  generation fails the build. A standalone Cargo build must also generate
  both inventories within its Cargo build output, rerun when either inventory
  disappears or a lockfile changes, and fail if generation fails.

All integration tests use isolated directories and synthetic credentials.
Real-provider and platform tests are reported separately from simulated tests.

## Governance: exact merge candidates

Before any integration branch advancement, all project checks must evaluate
the exact proposed merge result, not only its source branch. The local
`pnpm merge:check <target> <source>` command validates a signed candidate in
an independent temporary repository without promoting any branch. Conflicts,
dirty input, signing/check failures, candidate mutations and moved input refs
fail closed. See [acceptance criteria](merge-safeguards.spec.md).
`main` is the integration branch; absent `dev` and `master` remain unresolved.
Local hooks are not server enforcement. Protected merge-queue CI is required
for an authoritative result and must repeat checks if the merge result changes.
