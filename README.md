# NeuroLink GUI

A lightweight cross-platform desktop GUI for the
[Juspay NeuroLink CLI](https://github.com/juspay/neurolink).

## Supported platforms

- Windows desktop
- Linux desktop
- Windows WSL with optional WSL distribution selection
- WSL/Linux desktop via WSLg

## Runtime

NeuroLink must be installed or available through `npx` in the target runtime.
For a global CLI:

```bash
npm install -g @juspay/neurolink
```

Set `NEUROLINK_EXECUTABLE` to a custom executable path when needed.

## Desktop management

Generate provides a basic text form after explicit 13.20.6 activation and
model-registry loading. Choose a general/reasoning registry model, enter prompt
and optional system instructions, and adjust creativity and output tokens.
Confirmation warns about provider charges and configured integrations. Tools
and internal fallback are disabled; prompt/system input is limited to 8 KiB
UTF-8 and stdout to 8 MiB. Results display escaped text and only SDK-reported
provider/model identities, never inferred identities or extra response metadata.
Navigation retains the result; changing runtime context clears it. Cancellation
uses the same owned process as other CLI actions. Prompts are not copied into
Execute or activity logs. Source and synthetic tests are not real provider,
packaged desktop, streaming, media, Linux or WSL certification.

The GUI discovers providers and models from the selected NeuroLink runtime
and inspects stored account metadata directly. The provider list comes from `setup --list` and
may not include every supported provider. Account import, removal, enabling
and disabling are temporarily unavailable in the dedicated interface:
Current NeuroLink 13.20.6 source still proceeds without its token-store lock
on errors or timeout, risking lost
updates from concurrent external writers. The advanced runner does not enforce
this restriction. Stored account flags and token-field presence do not establish
authentication, connection or proxy-pool status. Provider and model lists are
read-only. Key and connection inventories are unavailable because their
discovery has not been verified. Local inventory notes and their editors are
no longer shown; previously stored notes remain untouched in browser storage
and are not applied to NeuroLink.

The SDK's 13.20.6 account reader can also quarantine malformed token storage.
The dedicated account view now uses a pure reader instead of that SDK command:
activate a trusted 13.20.6 installation, leave the file field blank for its Node
runtime's home/.neurolink/tokens.json, or enter an absolute file path. It supports
observed schema 2.0, plain JSON and modern/legacy obfuscation, limits files to
8 MiB and rows to 4096, and never returns token values or repairs files.
Search/page exact stored keys; absent flags stay unreported and expiry is raw
epoch-millisecond metadata, including values outside the Date range. Legacy
storage cannot certify original non-Latin-1 identities. Missing files and
private errors are explicit, not a healthy empty account pool. Source tests
cover the native IPC, codecs and interface; packaged/native Linux/live WSL
certification and safe mutations remain pending.

After inspecting an installation in Installation, Providers can load its
117-provider declarative catalogue from the observed NeuroLink 13.20.6 source
snapshot. Search identities and aliases, page through contracts and inspect
protocol, credential-field names and environment requirements. Grouped
credentials retain their together/alternative semantics. SDK modules and CLI
entries are not executed by this acquisition, and no profile is created.
This catalogue is not a list of connected providers or an authentication
guarantee; it does not activate the candidate for other CLI operations.
Changing inspected paths or distribution clears the catalogue target;
verification events use generic activity-log messages without paths or keys.

The Configuration view displays dotenv, JSON and YAML files as searchable,
paginated field tables with values masked by default. File imports work
without opening a destination. Source, imported and unsaved draft values are
identified separately from effective runtime configuration. Revealing values,
opening the advanced raw editor and exporting decoded text require confirmation.
Original decoded text is preserved for export, including comments and unknown
fields; no original binary-encoding guarantee is made.
Saving existing files is disabled on all runtimes:
Linux replacement can race concurrent changes, and Windows and WSL lack
established permission and conflict guarantees.
Treat configuration files and raw exports as sensitive.

JSON files with `mcpServers` also show a searchable server-declaration table
and selectable, paginated fields. Discover the project's `.mcp-config.json`
or open/import an explicit JSON file. Invalid maps and non-object entries
are reported without discarding generic fields. All values remain masked
until the same reveal confirmation is accepted. Unknown fields and literal
environment references are preserved; defaults, transport inference,
SDK validity, trust, connectivity and running state are not claimed.
Inspection never executes commands, connects URLs or writes a trust store.
This is file inspection, not runtime MCP management.

A masked OpenAI form can create a new `.env` in an existing native Windows
directory on a fixed NTFS drive, without links in its path. The new file is
private to its owner and SYSTEM; an existing file is never replaced. Import
accepts only `OPENAI_API_KEY`, optional `OPENAI_MODEL` and comments. Syntax
validation is not a connection test. Inherited environment values,
`DOTENV_CONFIG_PATH` and `NEUROLINK_DOTENV` can override or disable loading.
Linux and WSL creation remain unavailable.

The Logs view stores bounded activity records locally and supports status
filtering, search, clearing, and JSON export. Existing logs from earlier
versions remain separately stored and are not included in the new log view.

The Execute view remains available for dynamic commands, interactive stdin,
streaming output, and process cancellation.

Advanced-runner native Windows executions are assigned a kill-on-close job
before their initial thread runs. Cancellation and normal root exit terminate
the command's owned descendants before output readers are joined, without stopping unrelated
processes. Startup failure cleanup is bounded and reports unconfirmed
termination. Linux and WSL descendant cleanup is not yet verified.

Registry stats in Models displays totals, provider/category/capability counts
and listed pricing from NeuroLink 13.20.6. The selected runtime and working
directory are version-checked; this is registry metadata, not usage billing
or a provider connectivity test. Zero listed input rate does not imply that
output is free.

Model details resolves a loaded registry entry or a model name/alias into a
read-only table of the SDK's identifier, provider, capabilities, listed rates,
performance, rounded limits and aliases. Resolution is version-checked for
13.20.6 in the selected context; context/version changes discard old details.
This is not a provider connection test.

Compare models adds registry entries or names/aliases to a selection and
displays SDK price/context extremes, capability and performance groups, and
the full returned details of each model. Single entries and repeated references
are supported. Unknown references are not silently omitted: incomplete
comparisons fail and clear the result. Selection and results reset with the
runtime context. This is read-only registry metadata, not usage billing.

Search and Recommend expose the SDK's ranking preferences and structured
scores, explanations, alternatives and full model details. Search is not a
model-name filter, and preferences are not strict requirements. Provider
down-ranking and capability preferences do not guarantee exclusion/support.
Scores may exceed 100; SDK explanations are unverified, not billing or
connection checks. The ignored fast and search-conversation flags are not
presented as working controls. Incomplete numbers and zero thresholds fail
before invocation; malformed or stale responses do not publish results.

Installation also offers read-only inspection of a trusted Node executable
and a selected NeuroLink package directory, including POSIX paths in selected
WSL. A table shows canonical runtime paths, package identity and version
without importing the SDK or running its CLI entry. The inspected candidate
is not activated by inspection alone; discovery is not signature, compatibility
or connectivity verification. Use this installation separately verifies its
six-field identity for the observed 13.20.6 contract without running the CLI.
Subsequent provider/account/model/help and advanced actions use its canonical
Node and entry, revalidating before every execution. Path/distribution changes
disable selected actions without falling back; Use detected CLI is explicit.
Selected help discovery requires Discover commands, never automatic SDK startup;
the advanced runner stays disabled until its command is discovered for that target.
Global npm maintenance and file inspection remain separate from this target.
The isolated native test profile refuses inspection and activation before any
Node network guard can be removed. Native/Linux/WSL delivery remains unverified.

## Development

```bash
npm exec --yes pnpm@10 -- install
npm exec --yes pnpm@10 -- dev
npm exec --yes pnpm@10 -- tauri dev
```

Run checks:

```bash
npm exec --yes pnpm@10 -- test
npm exec --yes pnpm@10 -- lint
npm exec --yes pnpm@10 -- build
```

Application builds, direct `vite build` and standalone Cargo builds require
Syft 1.34.1 and generate CycloneDX SBOMs; standalone Cargo builds also require
Node.js. See [Build SBOMs](docs/sbom.md) for output locations and limitations.

The Rust process runner is under `src-tauri/src/lib.rs`. The GUI passes
arguments as a process array and never evaluates command text in a shell.

### Isolated native verification

Windows debug builds can compile with `NEUROLINK_GUI_TEST_PROFILE` set to a
fresh absolute directory on a local fixed drive. Its parent must exist and
have no reparse points. Startup creates a marked test root, redirects HOME,
Tauri storage, npm configuration/cache, temporary files and cwd, removes
inherited credentials, and preloads a Node network guard. Existing unmarked
directories and changed bootstrap files are refused without replacement.
WSL and configuration paths outside the test root are refused. The window
title includes `[isolated test]`.

This is a trusted-code test fixture, not an OS sandbox: it blocks Node socket,
UDP send and fetch operations, but does not confine arbitrary native code.
It is not a production configuration feature. Native launch and form submission
still need specific approval; isolated Rust tests do not prove packaged IPC.
Leave the variable unset for normal builds and packages. A release build with
the variable set refuses startup rather than silently using the real profile.

The optional `tests::isolated_profile_enforces_command_boundaries` Rust test
requires compilation with a fresh test root. It verifies refusal of WSL and
out-of-root creation, then creates a synthetic `.env` inside the root without
launching the GUI. Clean up only that explicitly chosen fixture directory.

## Repository governance

This repository is governed by
[.specify/memory/constitution.md](.specify/memory/constitution.md). Coding
agents must also follow [AGENTS.md](AGENTS.md).

Resume and handoff retain nested and unknown non-secret delivery metadata,
including acceptance criteria, dependencies, test evidence and source lots.

Resume work with:

```bash
pnpm agent:resume
```

Create a domain-owned branch with:

```bash
pnpm branch:new feature cli-runtime alice fix-stream-cancel
```

Install local hooks:

```bash
npm exec --yes pnpm@10 -- prepare
```

Do not install another hook manager over the Husky launcher.

The hook policy is progressively stricter for release and hotfix branches.

Validate a proposed merge without updating any branch:

```bash
pnpm merge:check main <committed-source-ref>
```

See [merge safeguards](docs/merge-safeguards.md) for prerequisites, evidence,
hook limitations, version reconciliation and required server protection.
