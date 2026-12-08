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

The GUI discovers providers, models and authenticated accounts from the
selected NeuroLink runtime. The provider list comes from `setup --list` and
may not include every supported provider. Account import, removal, enabling
and disabling are temporarily unavailable in the dedicated interface:
NeuroLink 13.20.2 may proceed without its token-store lock, risking lost
updates from concurrent external writers. The advanced runner does not enforce
this restriction. The account list does not expose proxy-pool status; token
status must not be interpreted as pool status. Provider and model lists are
read-only. Key and connection inventories are unavailable because their
discovery has not been verified. Local inventory notes and their editors are
no longer shown; previously stored notes remain untouched in browser storage
and are not applied to NeuroLink.

The Configuration view can discover and open configuration files, validate
JSON/YAML and export their contents. Saving existing files is disabled on all runtimes:
Linux replacement can race concurrent changes, and Windows and WSL lack
established permission and conflict guarantees.
Treat configuration files and raw exports as sensitive.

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
