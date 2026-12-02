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

The GUI provides typed inventory screens for users/auth accounts, key
references, providers, connections, and models. Records can be searched,
created, edited, and deleted with destructive-action confirmation.

The Configuration view discovers NeuroLink YAML/JSON files, supports explicit
native or WSL paths, validates JSON/YAML, imports and exports files, creates a
timestamped backup, and saves atomically.

The Logs view stores bounded, redacted activity records locally and supports
status filtering, text search, detail review, clearing, and JSON export.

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

The Rust process runner is under `src-tauri/src/lib.rs`. The GUI passes
arguments as a process array and never evaluates command text in a shell.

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
python -m pre_commit install
```

The hook policy is progressively stricter for release and hotfix branches.
