# Build SBOMs

Install [Syft 1.34.1](https://github.com/anchore/syft/releases/tag/v1.34.1)
for the build host and place it on `PATH`, or set `SYFT_BINARY` to its
executable. CI downloads that exact version. Syft is used offline against the
two committed lockfiles and its version is checked before every build.
Install JavaScript dependencies with `pnpm install --frozen-lockfile`.

`pnpm build` produces `dist/sbom/javascript.cdx.json` and
`dist/sbom/rust.cdx.json` in CycloneDX JSON format. Direct `vite build`
invocations use the same generator, including when `--outDir` is changed.
Tauri's existing
`beforeBuildCommand` invokes this same build; the SBOM files are included in
its embedded frontend assets. CI also uploads the two files alongside the
native bundles, separately accessible as build artifacts.

The inventories represent the resolved lockfiles, including transitive,
development, build and target-specific dependencies, not only dependencies
actually shipped on the current platform. They do not inventory OS libraries,
the Rust toolchain, binaries, or dynamic external NeuroLink installations.
Cargo metadata is checked with `--locked`; stale Rust resolution, a missing
or incorrect Syft version, an empty inventory, or a generation error fails the
build. Timestamps and identifiers in the documents may vary between runs.
Standalone `cargo build` and `cargo test` also generate both inventories in
the app build script's `OUT_DIR/sbom` directory under the Cargo target
directory. Cargo prints the exact path as a build warning. This requires
Node.js and Syft even for direct Cargo invocations. Cargo tracks the lockfiles,
generator, Syft configuration, `SYFT_BINARY`, and generated inventories; a
missing inventory causes regeneration. Cached Cargo invocations may reuse
existing inventories when none of these inputs has changed.
Direct Cargo builds do not rebuild `dist`; any embedded frontend and its
embedded SBOM can therefore be older than the Cargo-side inventories. Use
`pnpm tauri build` for a synchronized application package.

Run `pnpm sbom:test` to check both inventories and the failure path. For a
standalone Cargo integration check, run
`node --test scripts/sbom/cargo.check.mjs`; it builds in a temporary Cargo
target directory, verifies regeneration, and checks failure without Syft.
For a packaging check run `pnpm tauri build --debug` and inspect the CI-style
artifacts under `dist/sbom` and `src-tauri/target/debug/bundle`.
