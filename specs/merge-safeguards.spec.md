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
8. Apply commit version validation according to the actual candidate parent
   count. A one-parent candidate retains the ordinary exact `z + 1` rule,
   existing `y` progression and explicit `x` authorization. A genuine
   two-parent candidate must have four internally matching application
   versions equal to its second/source parent's four matching versions, and
   the source/candidate numeric `x.y.z` must be strictly greater than the
   first/target parent's internally matching version. Numeric comparison is
   component-wise, not lexical. Equal/same-version and lower-source merges,
   mixed versions, malformed/unresolvable version data, root candidates and
   octopus candidates fail closed. The exception permits separately versioned
   source history such as target `0.1.0` and source/candidate `0.3.3`; it does
   not authorize an `x` change or infer owner approval. Failed reconciliation
   blocks checks. Existing commits are not rewritten.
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

## Version-rule regression contract

Before changing the candidate checker, add failing Node tests for a signed
two-parent candidate whose source has several ordinary, versioned commits and
whose source version is above the target but not `target.z + 1`; numeric
ordering across multiple digits; equal and lower source versions; source,
target and candidate four-file mismatches; unauthorized major-component
changes; and zero-, one-, two- and three-parent candidate handling. Preserve
the ordinary one-parent policy and existing exact signed-candidate validation.
Run the focused governance tests and observe the new merge cases fail before
implementing the merge-specific validator. Then require those tests, the
existing governance suite, and the full project checks to pass on the final
tree.
