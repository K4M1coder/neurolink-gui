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

## OpenAI new-configuration lot

1. Verify installed 13.20.6 dotenv and proxy contracts without real data or
   provider network. Record effective-source and environment precedence.
2. Before implementation, add focused failing tests for new-file creation,
   collisions, permission safety, invalid inputs, imported data and UI.
3. Implement a dedicated create-only backend and form, keeping existing writes
   blocked. Reject unsupported platforms rather than weakening secrecy or
   no-overwrite guarantees.
4. Verify real CLI readback in clean, isolated processes; run UI, Rust, lint
   and build tests and inspect a mock rendering. Record platform limitations.

A Windows synthetic prototype established private ACL creation and exclusive
hardlink collision refusal, but path-based publication is unsafe: replacing
an ancestor junction redirected the hardlink even while the temporary file
was held exclusively. Opening that junction without delete sharing also did
not prevent removal in the reproduction. Resolve path identity without
relying on those assumptions before exposing the creation operation.
An isolated NT handle-relative hardlink prototype instead linked the original
file into the opened directory despite junction substitution. This is a
candidate mechanism, not proof of complete path or permission safety.
The Windows implementation uses handle-relative traversal, rejects reparse
points and unsupported volumes, creates a protected owner-and-system ACL,
and publishes without replacement. Synthetic tests also cover access denial,
concurrent creation and junction collisions. A separate synthetic conversion
probe observed NT refusing a relative create after the opened directory was
converted to a junction.
