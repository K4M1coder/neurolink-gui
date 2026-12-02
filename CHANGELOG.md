# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Tauri 2 desktop shell for Windows, Linux, and WSL.
- Shell-free NeuroLink subprocess runner with streaming and cancellation.
- Dynamic NeuroLink command-help discovery.
- Agent Manager constitution, resume protocol, and branch-aware hooks.
- Local environment inspection and NeuroLink npm install/update/uninstall management.
- Dedicated Configuration, Providers, Authentication, Models, and Execute surfaces.
- Interactive stdin bridge for CLI setup and authentication prompts.
- Typed inventory tables and CRUD for users/accounts, key references,
  providers, connections, and models.
- Direct NeuroLink configuration discovery, editing, validation, backup,
  import/export, and atomic save.
- Persistent, searchable, redacted activity logs.
- CycloneDX SBOMs for JavaScript and Rust dependencies in application builds
  and Tauri packages; Syft 1.34.1 is required.

### Changed

- Preserve Windows paths and quoted prompts as separate CLI arguments.
- Discover the selectable command list from the installed NeuroLink top-level help.
- Apply working directories and explicit distributions consistently to WSL discovery and execution.
- Expand secret-shaped output redaction for bearer tokens and JWT values.

### Fixed

- Generate SBOMs for direct Vite builds as well as package-script builds.
- Generate SBOMs for standalone Cargo builds, including regeneration when
  an inventory is missing; Cargo builds now require Node.js and Syft.

## [0.1.0] - 2026-11-27

### Added

- Initial public repository and React/TypeScript/Tauri scaffold.
- Windows MSI and NSIS debug packaging.
- Vitest and Rust unit-test foundations.
