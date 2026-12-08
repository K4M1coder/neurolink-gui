# Exact merge safeguards

## Local preflight, not branch promotion

The integration/default branch is `main`; this repository has no `dev` or
`master`. A request for `dev` -> `master` needs owner clarification. Do not
create either branch, substitute production or run an actual merge to guess.

On a clean committed checkout, with Git supporting `merge-tree --write-tree`:

```bash
pnpm merge:check <target-ref> <source-ref>
```

For example, `pnpm merge:check main HEAD` validates the committed current
topic against the current local `main`. It does not fetch remote changes.
Use explicitly refreshed refs through your authorized workflow when needed.
When pnpm is not installed, the equivalent is
`npm exec --yes --package=pnpm@10.34.9 -- pnpm merge:check main HEAD`.

The driver:

1. Rejects a dirty caller and resolves both explicit refs to commit SHAs.
2. Uses `git merge-tree --write-tree` to calculate the default two-parent merge
   result; conflicts stop the command before checks.
3. Creates a **signed**, unreferenced candidate via `git commit-tree -S`. Git's
   configured signing provider must succeed. There is no unsigned fallback.
   This is a validation object, not a branch commit or release.
   Its message uses a Conventional Commit subject and the project co-author trailer.
4. Fetches that object into a new temporary independent repository and checks
   it out detached. The temporary repository and its check subprocesses use
   an owned empty Git template and ignore external global and system Git
   configuration. Local hooks installed in that repository remain active.
   The caller's Git configuration is retained for candidate signing.
   No existing worktree, branch ref or index is changed by the driver.
5. Runs `pnpm install --frozen-lockfile`, then `pnpm checks`. This includes
   candidate version validation, governance tests, application tests, lint,
   SBOM generation tests, frontend build, locked Rust tests, standalone
   Cargo/SBOM regression tests, and locked native debug packaging.
   The command list and scripts are read from the candidate itself, not from
   the worktree that launched the preflight.
6. Rejects changed candidate HEAD/content/index or moved input refs, then emits
   JSON with `target`, `source`, `candidate`, `tree` and executed `commands`.
   A nonzero/signal/missing-command exit fails closed; later commands do not run.
7. Removes only its owned temporary repository in a `finally` block. On a
   hard interruption, an OS-temporary directory may remain; inspect the exact
   `neurolink-merge-check-*` directory before manually removing it.

Candidate identifiers are printed before checks, so a failed run still identifies
the proposed input/tree. Only exit zero and the final JSON indicate success.
Temporary builds and packages are deleted with the repository; CI retains its
own packages and SBOMs. Unreferenced candidate objects remain in the caller's
object database until normal Git garbage collection.

## Reproducibility and boundaries

Install the project's locked pnpm dependencies, Node 24+, Rust/Tauri toolchain,
platform native dependencies and Syft **1.34.1**. Set `SYFT_BINARY` to the Syft
executable if it is not on PATH. The same eight checks run via `pnpm checks` and
CI on both Windows and Linux. Rust builds use the Cargo lockfile; native
toolchain versions and OS still affect build artifacts.

Release validation is an explicit stricter mode: use
`pnpm merge:check <target-ref> <source-ref> --release` to run the same checks
and then `pnpm release:check` on the candidate, or `pnpm checks:release` on the
current checkout. The release checker is unchanged and requires a real
changelog entry. An unreleased development version fails that release gate;
do not fabricate an entry or treat ordinary checks as release approval.
CI separately runs that release gate for release-branch pushes, pull requests
targeting release branches, and merge groups based on release branches.

Evidence binds fixed parent SHAs to an exact **tree**, not a future commit SHA:
timestamps, author/committer metadata and signatures can change the commit ID.
Record Git/toolchain versions and configuration when reproducing a run.
The driver uses the caller's Git default merge configuration/attributes; it
does not certify octopus merges, custom strategy flags, squash or rebase
results. A fast-forward has different commit metadata. Any final tree differing
from the tested tree requires another full run. Repository code and lifecycle
scripts must be trusted: a separate repository is not an OS security sandbox.
There is deliberately no `--skip`, promotion command or reusable approval token.
Identical input commits are rejected instead of silently constructing a
single-parent commit.

## Commit versions and concurrent branches

The candidate gate checks the actual parent count. A one-parent candidate
reuses `readVersions`/`validateVersions` and the ordinary exact `z + 1` rule
(including the existing `y` progression). A genuine two-parent candidate
requires all four candidate versions to match all four versions in `HEAD^2`
(the source parent), and requires that numeric version to be strictly greater
than the four matching versions in `HEAD^1` (the target parent). Comparison is
numeric by component: `0.10.1` is greater than `0.9.9`. This narrowly permits
a source that accumulated ordinary versioned commits, for example target
`0.1.0` and source/candidate `0.3.3`; the merge does not increment the source
patch again.

Same/equal-version and older-source merges, any internally mixed set of four
versions, malformed/unreadable parent data, root candidates and candidates
with more than two parents fail closed. A merge cannot authorize an `x`
change: the candidate gate retains the existing no-inferred-authorization
policy; an environment variable, source branch or merge strategy is not owner
approval. Ordinary pre-commit major-authorization behavior is unchanged.
Signatures, candidate parent/tree identity and branch/history safeguards are
unchanged. CI fetches complete history so both parents are available. Unit
tests alone are not this commit-level check.

Two concurrent branches both at `0.1.5` do not authorize a new merge commit at
`0.1.5` when the target is already `0.1.5`: the proposed result needs `0.1.6`
in package, Tauri, Cargo and the application's Cargo.lock entry. Prepare an
explicitly reconciled source/candidate and rerun all checks; do not rewrite
existing commits or simply approve the source SHA. A source containing several
commits may also fail the exact first-parent increment. Do not silently choose
a lower version or amend history to satisfy the gate; obtain an explicit
integration plan when the versions cannot be reconciled safely.

The automated candidate check deliberately refuses `x` changes: an environment
variable is not proof of owner authorization. An authorized `x` change needs
a reviewed trusted server approval mechanism before promotion. The check cannot
infer whether an implementation is major enough to require `y + 1`; review
must establish this. It checks the event candidate, not all intermediate commits
in a push. If every admitted commit must be enforced remotely, the trusted
server must also walk and validate each newly admitted commit against its first
parent, respecting the policy adoption boundary rather than retroactively
rejecting history. Queue batch composition and server-generated commits can
change first parents or versions; use small queue groups and require a fresh
successful result for the final candidate.

The pre-commit hook remains active and unchanged. Install dependencies normally
to generate the local Husky launchers; confirm `git config --get core.hooksPath`
and the local `.husky/_/pre-commit` launcher resolve to `.husky/pre-commit`.
Do not install competing hook managers over it. Existing hooks cannot guarantee
all commits, merges, pushes or fast-forwards: local configuration, plumbing,
`--no-verify`, web merges and other clients can bypass them. In particular,
pre-merge-commit is not a universal merge gate, and pre-commit is not invoked
for every automatic merge. This batch does not add a misleading merge hook.
Git also exports repository-local variables to hooks. Tests that create another
repository must clear every inherited `GIT_*` variable for its Git subprocesses;
otherwise a fixture can modify the caller's index even while its tests pass.
Synthetic Git subprocesses must also exclude external global and system
configuration and templates; clearing `GIT_*` alone does not isolate them.
This isolation is not a reason to disable the actual project hook.
Verify the committed tree after a hook-checked commit, not just its exit status.

## Required server protection (not configured by this change)

Repository administrators must configure and verify rulesets on the actual
integration/release branches:

- Require pull requests, reviews and the Windows/Linux `test` matrix checks;
  bind required checks to the trusted CI application and protect workflow,
  governance and check-script changes with review/CODEOWNERS as appropriate.
- Use a merge queue, require its checks, and run CI on `merge_group` (included
  here), not just the source SHA. PR CI checks the provider's proposed merge
  ref; queue CI checks the queue candidate. Rebuild when the base/queue changes.
- Restrict direct pushes, force pushes, deletions and bypass actors, including
  administrators and automation. Apply equivalent checks to allowed
  fast-forward or alternate update paths; disable paths that cannot guarantee
  candidate validation. A plain required source-branch status is insufficient.
- Require verified signed commits and ensure the chosen server merge method and
  actors satisfy that policy. Do not disable signing if a provider or local
  signing agent cannot sign.
- Ensure CI checkout is the event candidate and that only successful full
  matrix checks authorize advancement of that same tree. If the hosting
  platform cannot enforce it, use a trusted server-side gate with atomic
  expected-old-ref updates and repeat validation on races.

No ruleset, remote branch, push, merge or production setting is changed here.
Local success alone is never authorization to advance a shared branch.
