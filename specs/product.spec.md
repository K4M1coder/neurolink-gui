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

## User-visible acceptance criteria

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
