# NeuroLink GUI completion tasks

## 1. Acceptance criteria

- [x] A missing NeuroLink runtime produces a clear setup error.
- [x] Top-level help and command-specific help are visible after discovery.
- [x] Prompts containing spaces survive argument construction unchanged.
- [x] Repeatable file/image options remain separate arguments.
- [x] A running process can be cancelled.
- [x] Secret-shaped output is redacted.
- [x] Native Windows and Linux paths are never shell-interpolated.

## 2. Implementation

- [x] Parse top-level commands from authoritative NeuroLink help.
- [x] Preserve native Windows paths and quoted arguments.
- [x] Apply WSL working directories to discovery and execution.
- [x] Extend redaction for API keys, bearer tokens, JWTs, and password assignments.
- [x] Add accessible and responsive desktop states for ready, running, failed, and cancelled processes.

## 3. Installation and management

- [x] Detect Node.js, npm, NeuroLink and WSL runtimes.
- [x] Install/update/uninstall NeuroLink through npm argument arrays.
- [x] Expose configuration init, show, validate, export and reset.
- [x] Expose provider discovery, setup, status and authentication.
- [x] Expose model list, search, best, resolve, compare and stats.
- [x] Keep secrets out of persisted state, logs and UI output.
