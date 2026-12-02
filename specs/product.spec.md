# NeuroLink GUI product specification

## Platform

The application is a native Tauri desktop client for Windows and Linux desktop.
On Windows it may execute NeuroLink natively or inside a selected WSL
distribution. In WSL/Linux desktop mode it executes NeuroLink directly.

## Command contract

The CLI installed for the target runtime is authoritative. The GUI discovers
top-level help and command-specific help dynamically and never assumes that an
undocumented flag is safe or accepted.

The raw arguments field may express any positional or option supported by the
selected NeuroLink command. Arguments are passed as an array to the process
runner; they are never joined into and evaluated as a shell command.

## Process behavior

- stdout and stderr are captured independently and streamed to the output view.
- API keys, access tokens, passwords, and likely token-shaped values are
  redacted before events reach the UI or logs.
- cancellation terminates the selected child process.
- working directory and WSL distribution are optional explicit inputs.
- process failures retain useful diagnostics and a stable exit status.

## Acceptance

1. A missing NeuroLink runtime produces a clear setup error.
2. Top-level help and command-specific help are visible after discovery.
3. Prompts containing spaces survive argument construction unchanged.
4. Repeatable file/image options remain separate arguments.
5. A running process can be cancelled.
6. Secret-shaped output is redacted.
7. Native Windows and Linux paths are never shell-interpolated.
8. The GUI detects Node.js, npm, NeuroLink, and the target runtime.
9. The GUI can install, update, and verify NeuroLink globally in native Windows
   or a selected WSL distribution.
10. The GUI exposes the NeuroLink `config` workflows init, show, validate,
    export, and reset with destructive reset confirmation.
11. The GUI discovers providers and exposes provider status, setup, and
    authentication workflows.
12. The GUI exposes model list, search, best, resolve, compare, and stats
    workflows using the installed CLI as the source of truth.
13. API keys, OAuth tokens, and other secret-shaped values are never persisted
    or displayed by the GUI.
14. The GUI presents NeuroLink users/auth accounts, keys, providers,
    connections, and models in searchable list/table views.
15. Every inventory entity can be created, inspected, updated, and deleted
    through typed GUI actions; destructive actions require confirmation.
16. Configuration files can be discovered, opened, validated, edited, backed
    up, and saved directly without requiring the CLI output view.
17. Configuration writes are atomic and preserve native Windows, Linux, and
    WSL paths.
18. The GUI persists redacted structured activity logs and exposes search,
    filtering, detail, export, and bounded retention.
