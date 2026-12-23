---
name: github-ci
description: >-
  Design, set up, optimize, harden, audit, or debug GitHub Actions CI workflows
  (.github/workflows/*.yml), including trigger/path filtering, deadlock-free required status check
  gates, GitHub Rulesets and merge queues (merge_group), runner matrices, dependency caching,
  reusable workflows and composite actions, artifact handoffs, and supply-chain security linting
  (actionlint, shellcheck, zizmor, SHA pinning). Pairs with program-release for release pipelines.
---

# GitHub Actions CI Engineering

Optional companion sub-skill for **GitHub-hosted repositories** (suggested by `program-release` when a repo is hosted on GitHub, never compulsory). Scale ceremony to the repo's tier—solo tools need a clean fast workflow, while team and multi-target repos layer gates, caching, and security checks.

### Core CI Principles (Scale to Fit)
- **Least-privilege:** Top-level `permissions: {}` (or `contents: read`), per-job minimal elevation, `persist-credentials: false` on non-push checkouts, `pull_request` for untrusted PR code, and `env:` indirection for `${{ ... }}` expressions in shell steps.
- **SHA-pinned (Standard / Hardened tiers):** Pin third-party `uses:` to full 40-char commit SHAs (`# vX.Y.Z`) and container images to `@sha256:<digest>`.
- **Deadlock-free gate:** Required Status Checks should not depend directly on a workflow filtered by `paths`/`paths-ignore` (which leaves non-matching PRs stuck in `Expected`). Use an always-run aggregator gate job (and `merge_group` if merge queues are enabled).
- **Build-once:** Compile and package once on the primary runner, verify exact SHA-256 digests across artifact boundaries, and avoid repeating heavy compiles across parallel jobs or slim cross-OS smoke legs.
- **Linted-and-tested:** Validate workflows with `actionlint` (**with `shellcheck` on `PATH`**) and optionally `zizmor`, plus executable unit tests for critical release/security guards.
- **Options, not rigid recipes:** Treat runner labels, action versions, caching recipes, and timeout budgets in this skill and its references as options to explore and known pitfalls to check—verify current GitHub Actions docs, runner availability, and ecosystem tools rather than assuming a recorded example stays optimal.

---

## Step 1: Investigate Codebase, Auto-Suggest & Confirm CI Profile

Determine which mode applies:
- **Mode A — Setup / Harden CI:** Create or overhaul `.github/workflows/*.yml`, composite actions, caching, required-check gates, and security lint.
- **Mode B — Audit / Debug CI:** Diagnose failing, flaky, slow, deadlocked, or insecure GitHub Actions workflows.

### 1.1 Investigate the Codebase
Inspect the repository before recommending or writing workflows:
1. **Toolchains & checks:** Languages, lockfiles (`Cargo.lock`, `package-lock.json`, `pnpm-lock.yaml`, `uv.lock`, `go.sum`, `pixi.lock`), formatters, linters, typecheckers, test suites, build targets, and docs sites.
2. **Portability & host assumptions:** Identify host-specific tests (hard-coded local paths, host ELF/sandbox harnesses) that must stay outside hosted CI vs portable checks, and whether the repo is `platform-agnostic`, `single-platform`, or `cross-platform`.
3. **Governance & existing CI:** Inspect branching policy (default: feature → `dev` → `main`), existing `.github/workflows/`, `.github/actions/`, `.github/dependabot.yml`, repo visibility (public vs private), and whether CI feeds a `program-release` pipeline.

### 1.2 Auto-Suggest & Ask the User to Choose
Never silently over-engineer a solo repo or force cross-OS matrices/merge queues unasked. Present a concise **Codebase CI Discovery + Recommended Profile** with a recommended default per open item and wait for confirmation (unless the user already specified or authorized defaults):
1. **CI Tier:**
   - *Lean / Solo:* Single `ci.yml` (`lint` + `test` + `build` on `ubuntu-24.04`), concurrency cancel, lockfile cache, `actionlint`.
   - *Standard Team:* Fast lint/typecheck split from tests/build, path-aware skips behind an always-run `ci-gate`, `actionlint` + `shellcheck` + `zizmor`, SHA pinning, Dependabot for `github-actions`, Rulesets.
   - *Hardened / Multi-Target:* Build-once + slim cross-OS consumer smoke, explicit-`paths` native dry-run matrix, reusable `workflow_call` builds (e.g., docs), executable workflow unit tests, `merge_group`.
2. **Triggers, Path Strategy & Rulesets:** Which branches (`dev`/`main`), whether required checks need an always-run `ci-gate`, and whether GitHub Merge Queue (`merge_group`) is used.
3. **OS / Runner Scope:** Linux-only vs Linux build + slim macOS/Windows consumer smoke vs full native multi-OS matrix.
4. **Docs & Release Coupling:** Standalone PR docs check vs reusable `workflow_call` build staged for `program-release`.

## Step 2: Load Matching Disclosed References

Read the reference(s) matching your task:

| Condition | Reference / Companion Skill |
| :--- | :--- |
| Security hardening, `actionlint`/`shellcheck`/`zizmor`, required-check gates, Rulesets/`merge_group`, Environments, executable workflow unit tests | [`references/security-and-gates.md`](references/security-and-gates.md) |
| Triggers, concurrency, ecosystem caching (Rust/Node/pnpm/Python `uv`/Go/Pixi), build-once/smoke-everywhere, artifact handoffs, reusable workflows vs composite actions, runtime gotchas | [`references/performance-and-patterns.md`](references/performance-and-patterns.md) |
| Binary release matrices, release channels, code signing, OIDC publishing, or release execution | Sibling skill `program-release` |

---

## Mode A: Setup / Harden GitHub Actions CI

1. **Author Clean Trigger, Concurrency & Timeout Skeleton:**
   - Include `workflow_dispatch` on every CI/docs workflow for manual rehearsal.
   - Set `concurrency` (`cancel-in-progress: true` on PR/branch CI; serialized `cancel-in-progress: false` on deploy/release workflows), `timeout-minutes` on every job, and `fail-fast: false` on OS/arch matrices.
   - Apply the deadlock-free gate pattern (or keep path-filtered workflows outside mandatory Rulesets).
2. **Wire Minimal, Build-Once Jobs & Caching:**
   - Deduplicate repeated setup/cache steps into local composite actions (`.github/actions/<name>/action.yml`); expose multi-job build pipelines (e.g., docs) via `on: workflow_call` with zero deploy permissions.
   - Use frozen lockfile installs (`--locked`, `npm ci`, `--frozen-lockfile`, `uv sync --frozen`) and ecosystem-native caching.
   - Bind artifact SHA-256 across jobs, set `if-no-files-found: error`, `compression-level: 0` on pre-compressed archives, and `${{ github.sha }}-${{ github.run_attempt }}` in artifact names.
3. **Apply Full Security Hardening:**
   - Top-level `permissions: {}` (or `contents: read`), per-job minimal grants, `persist-credentials: false`, 40-char SHA pinning, `env:` indirection for `${{ ... }}`, zero secrets written literally to disk, and add `.github/dependabot.yml` (`package-ecosystem: github-actions`) to keep pinned SHAs current.
4. **Lint & Test Workflows Locally:**
   - Run `actionlint` **with `shellcheck` on `PATH`** (0 warnings/errors).
   - Run `zizmor` if installed (or wire `zizmor` into CI).
   - For critical release/security workflows, add executable unit tests parsing `.github/workflows/*.yml` and running extracted guards against mocked tools and adversarial inputs.
5. **Emit Portal-Only Human Setup Checklist:**
   List one-time GitHub Settings actions the agent cannot apply in git (GitHub Rulesets & Required Status Checks, SHA Pinning Enforcement policy, GitHub Environments & `v*.*.*` tag deployment rules, Merge Queue toggle).

---

## Mode B: Audit / Debug Failing or Flaky CI

Diagnose systematically before editing:
1. **Reproduce & Classify:** Pull failing job logs (`gh run view <id> --log-failed`) and classify: syntax/expression bug, host-runner mismatch (hard-coded paths, missing tools, wrong `v`-prefix action tag), `paths-ignore` deadlock, permission/environment block, cache thrash, artifact visibility race, or registry propagation lag.
2. **Static Security & Lint Pass:** Run `actionlint` (with `shellcheck`) and `zizmor` across `.github/workflows/*.yml` to catch silent quoting bugs, case-insensitive Actions `==` traps, and injection risks.
3. **Fix Root Cause & Guard Against Regression:** Prefer structural fixes (bounded backoff, separate retry-safe jobs, offline dry-run rehearsal, `path.relative` containment, `ci-gate`) over blind reruns, and verify with `actionlint` + tests before pushing.

---

## Completion Criteria

- **Mode A is done only when:** Confirmed CI profile is implemented with zero unrequested bloat; all five invariants hold; `actionlint` (with `shellcheck`) passes cleanly; `zizmor` / workflow guard checks pass (where enabled); and the portal-only GitHub Settings checklist is explicit.
- **Mode B is done only when:** Root cause is verified from logs/code, structural fix is applied and linted with `actionlint` (`shellcheck` on `PATH`), and regression prevention is documented or tested.
