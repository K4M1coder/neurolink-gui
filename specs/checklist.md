# NeuroLink GUI completion checklist

- [x] `corepack pnpm test` passes.
- [x] `corepack pnpm lint` passes.
- [x] `corepack pnpm build` passes.
- [x] `cargo test --manifest-path src-tauri/Cargo.toml` passes.
- [x] Dynamic command discovery is covered by a frontend test.
- [x] Windows path preservation is covered by a frontend test.
- [x] Quoted prompts and repeatable options are covered by frontend tests.
- [x] WSL working-directory construction is covered by a Rust test.
- [x] Secret redaction is covered by frontend and Rust tests.
- [x] The Tauri debug package builds successfully.
- [x] Native and WSL environment inspection is implemented and tested.
- [x] NeuroLink global install/update actions use npm argument arrays.
- [x] Configuration workflows are visible and reset requires confirmation.
- [x] Provider setup/status and authentication workflows are visible.
- [x] Model discovery and selection workflows are available.
- [x] Secret-bearing output is absent from logs and persistence.
