# Desktop-shell bounded inventory removal

1. Keep the existing NeuroLink discovery adapters and their runtime context;
   remove local-note navigation, rendering and mutation paths from the shell.
2. Do not initialize, migrate, rewrite or remove the historical inventory
   storage key. Keep activity-log storage independent.
3. Keep installation, configuration viewing, logs and the advanced runner.
   Disable configuration saves in the form for every runtime and explain
   the Linux concurrent-write limitation.
4. Verify with synthetic browser storage and mocked IPC, including discovery,
   log clearing and a loaded Linux configuration; then run the frontend,
   build and Rust checks and inspect a browser preview without real data.

## Git isolation failure-path repair

Protect the synthetic repository's config and index with a final comparison
around child execution, including failed execution. Reuse the sentinel setup
for the existing inherited-variable cases. Add regressions that deliberately
modify only synthetic config or index before a failing child exits. Preserve
unexpected differences and report their path; clean up only verified fixtures.
Do not change the shared index, Git configuration, signing or real hooks.
