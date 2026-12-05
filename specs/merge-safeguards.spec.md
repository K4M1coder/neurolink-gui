# Exact merge candidate validation

## Scope and acceptance

The integration branch is `main`. Neither `dev` nor `master` exists; this
batch must not create them, choose replacements, push, or merge shared branches.
The existing isolated work branch is the only branch that may receive commits.

1. `pnpm merge:check <target> <source>` resolves two explicit committed refs,
   refuses a dirty caller, and computes Git's default two-parent merge tree.
2. Before any branch advancement, a signed candidate commit with those exact
   parents and tree is checked in a temporary independent repository. Signing
   failure, conflict, missing ref or command, and nonzero/signal exits fail closed.
3. Frozen dependency installation and every project check (governance tests,
   application tests, lint, SBOM tests including standalone Cargo builds,
   frontend build, Rust tests and native debug packaging) run on that candidate,
   not on the source checkout. Explicit release validation additionally runs
   the unchanged `release:check` on the same candidate and fails closed.
4. Success identifies target SHA, source SHA, candidate SHA, tree SHA and commands.
   Changed input refs or tracked candidate content invalidate the result.
5. On success and failure, caller HEAD, index, working files and branch refs
   remain untouched. Only temporary owned repositories are cleaned up.
6. Tests cover success, combined-tree failure, conflict, missing refs, signing
   failure, dirty input, stale refs, candidate mutation and command failures.
7. Local hooks are advisory, not universal merge/push/fast-forward protection.
   Documentation specifies required server protection, merge-queue CI and
   signature policy. No check bypass or unsigned signing fallback is provided.
8. Reuse the version policy against the candidate's first parent.
   Concurrent branches with the same version cannot silently create an
   unversioned merge commit. All four versions must agree; failed reconciliation
   blocks CI and local preflight. Existing commits are not rewritten.
9. All synthetic and candidate Git subprocesses remove every inherited
   `GIT_*` variable, case-insensitively. Under a real hook invocation and
   deliberately contaminated environment, a separate sentinel repository's
   config, index, refs and worktree remain byte-for-byte unchanged.
10. Synthetic repositories and candidate checks do not inherit external Git
    global/system configuration or templates, including external hook paths.
    Test global hooks and template hooks with controlled markers, including
    successful and failed checks, while comparing sentinel config and index.
    Local hooks intentionally installed in synthetic repositories remain active.
    Caller Git configuration and signing remain available for the real signed
    candidate; the project's real pre-commit hook is never bypassed.

## Plan

Build only the governance delta on commit `9e1ad0f`, a descendant of `4c33537`;
do not reproduce the governance baseline or import GUI or Rust runner changes.
Use Node's test runner for Git integration tests, real temporary repositories
and ephemeral SSH signing keys. Use `git merge-tree --write-tree`,
`git commit-tree -S`, and a fetched detached checkout in a fresh repository.
Do not use reset, merge, shared worktree configuration or ref updates in the
validation command.
One fixed check list is shared by the validation command and CI. Existing
pre-commit policy remains active and unchanged; governance tests also run in CI.
For temporary repositories use a controlled Git profile and empty owned
template, explicitly propagated to their check subprocesses. Do not isolate
the caller's merge-tree and commit-tree signing configuration.

## Non-goals

No automatic promotion, branch creation for absent integration branches,
alternate merge strategies, conflict resolution, GUI changes or edits to
`src-tauri/src/lib.rs`. Tree identity is reproducible for fixed Git/version,
attributes and configuration; timestamps/signatures make commit SHA vary.
This tool executes project code, not an adversarial-code sandbox.
