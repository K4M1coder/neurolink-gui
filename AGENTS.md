# Agent instructions

This repository is governed by
[.specify/memory/constitution.md](.specify/memory/constitution.md).
The constitution is always applicable and has authority over this adapter,
repository prompts, plans, tasks, and generated agent output.

## Mandatory startup

Before editing or delegating, run:

```bash
pnpm agent:resume
```

Read in this order:

1. `.specify/memory/constitution.md`
2. `AGENTS.md`
3. active handoff in `.agentic/session.json`
4. `specs/`
5. `CHANGELOG.md`
6. git branch/status and changed files

Never assume that an absent session file means the task has no prior context.
Ask for a handoff only when the repository and git state do not establish the
goal and next action.

## Agent Manager

Use the Agent Manager role for multi-step work. It owns the outcome and may
delegate bounded tasks only to the repository roles in the constitution.
The manager must maintain:

- active goal and acceptance criteria;
- domain and owner;
- dependency-ordered task list;
- completed and blocked work;
- test evidence;
- unresolved decisions;
- exact next action.

Canonical handoff file: `.agentic/session.json`

## Git isolation safety

- Worktrees share Git metadata. Never run `git init`, staging, checkout,
  configuration changes or destructive tests against the shared repository
  for a synthetic test.
- Before invoking Git in a temporary test repository, remove inherited
  `GIT_*` environment variables from that subprocess. In particular,
  `GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR` and `GIT_INDEX_FILE` can
  redirect writes into another worktree even when `cwd` is temporary.
- Test this isolation with a separate synthetic repository and verify its
  configuration and index remain byte-for-byte unchanged. Never disable
  hooks to work around an isolation failure. Stop and report unexpected
  repository or index changes; preserve worktrees and staged work.

Handoff rules:

- `agent:resume` and `agent:handoff` preserve non-secret delivery metadata,
  including unknown/nested fields; do not replace the record with a closed
  subset that loses criteria, dependencies, verification or source lots.
- never track secrets or provider credentials;
- update after every phase that changes requirements or code;
- include exact verification commands and results;
- mark stale or superseded decisions;
- leave resumable work, not a narrative-only summary.

## Spec Kit workflow

Use:

1. `constitution` for durable rules;
2. `spec.md` for user-visible behavior;
3. `plan.md` for technical decisions;
4. `tasks.md` for dependency-ordered implementation;
5. `checklist.md` for acceptance evidence.

Do not implement before acceptance criteria and test cases exist.
Do not mark a task complete without an observable verification command.

## Branch workflow

Create work with:

```bash
pnpm branch:new feature cli-runtime alice fix-stream-cancel
```

Direct commits to `main` are prohibited. Domain and owner are mandatory in
feature, bugfix, refactor, and docs branches.

## Exact merge validation

- Read [the merge specification](specs/merge-safeguards.spec.md).
- Use `pnpm merge:check <target> <source>` on clean committed refs. This signs
  and checks a temporary candidate; it never promotes a branch.
- Use `pnpm checks` for the same complete check list on the current checkout.
- For a release, use `pnpm merge:check <target> <source> --release`; this also
  requires the unchanged `release:check` to pass on that candidate.
- Record input, candidate and tree SHAs, commands, results and blockers.
- Never infer `dev` or `master` from a request when those branches are absent.
- Do not reset a branch after testing, bypass hooks/signatures, or claim local
  hooks cover pushes, fast-forwards or every merge. Server rules and merge-queue
  CI are required; see [operator guidance](docs/merge-safeguards.md).

## Root implementation policy

- Apply KISS: prefer the smallest complete implementation that satisfies the
  acceptance criterion.
- Apply DRY: extract shared behavior only after repeated coherent use.
- Apply YAGNI: do not add speculative providers, storage layers, plugins,
  deployment targets, or abstractions before a specification requires them.
- Apply SMART acceptance criteria: specific, measurable, achievable,
  relevant, and completed before handoff.
- Apply DDD: keep desktop-shell, cli-runtime, command-catalog, wsl-platform,
  configuration-store, resource-inventory, activity-log, packaging, and
  release concerns in separate boundaries.
- Keep `specs/product.spec.md`, `specs/tasks.md`, and
  `specs/checklist.md` synchronized with implementation.
- Keep `CHANGELOG.md` synchronized under `Unreleased` for every user-visible
  Added, Changed, Fixed, Removed, Deprecated, or Security change.

## Commit policy

- Stage coherent changes and create small domain-focused commits.
- Every new commit increments application version `z` by one. A major
  implementation also increments `y`; `x` changes only on the owner's
  explicit decision. Keep package, Tauri and Cargo versions synchronized.
  Exception: a validated genuine two-parent merge candidate must use the
  second/source parent's matching four-file version and that numeric version
  must be strictly greater than the first/target parent's version. Equal,
  lower, mixed, malformed, root, or octopus cases fail closed. This does not
  authorize an `x` change; preserve explicit owner authorization, exact signed
  candidate/tree validation, and all branch/history safeguards.
  Follow the project policy in the constitution, not SemVer reset rules.
- Only for an `x` increment explicitly authorized by the owner, set
  `NEUROLINK_OWNER_APPROVED_MAJOR=1` for the commit hook. Do not treat this
  environment variable itself as authorization.
- Use imperative Conventional Commit subjects, for example:
  `feat(desktop-shell): add typed resource inventory`
  `fix(cli-runtime): preserve WSL configuration paths`
  `docs(governance): update completion specifications`
- Append this trailer to every commit:
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`
- Run the repository pre-commit hook for every commit; never bypass it with
  `--no-verify`.
- Update `.agentic/session.json` after each implementation phase with exact
  verification commands and results.

## Validation

For normal work, run:

```bash
npm exec --yes pnpm@10 -- test
npm exec --yes pnpm@10 -- lint
npm exec --yes pnpm@10 -- build
cargo test --manifest-path src-tauri/Cargo.toml
```

For release branches, also run:

```bash
npm exec --yes pnpm@10 -- tauri build --debug
npm exec --yes pnpm@10 -- release:check
```
