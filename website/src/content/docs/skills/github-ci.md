---
title: Set up GitHub Actions CI with github-ci
description: Use the optional github-ci companion skill to design, harden, optimize, or debug GitHub Actions workflows, required-check gates, caching, and security linters.
---

`github-ci` is an optional companion sub-skill for **GitHub-hosted repositories** that designs, hardens, and optimizes (**Mode A**) or debugs (**Mode B**) `.github/workflows/*.yml`. `program-release` suggests `github-ci` only when your repository is hosted on GitHub; you can also invoke `github-ci` standalone on any GitHub repository without using `program-release`.

## Prerequisites

Confirm these items before invoking `github-ci`:

- `github-ci` installed in `.agents/skills/` or `~/.agents/skills/` for a supported AI coding agent (see [Install and run release-skills](/release-skills/getting-started/)).
- A local checkout of a GitHub-hosted repository with committed lockfiles (for frozen-lockfile dependency caching).
- For local workflow verification: `actionlint` with `shellcheck` on `PATH` (otherwise run `actionlint` in CI); `zizmor` is recommended for security scanning.
- For **Mode B** debugging: GitHub CLI (`gh`) installed and authenticated (`gh auth status`) with read access to Actions logs.
- For Standard Team or Hardened tiers: GitHub repository Admin or Maintainer permissions to configure Rulesets, Required Status Checks, SHA Pinning Enforcement, Environments, and Merge Queue.

## Confirm a right-sized CI tier (Mode A)

Before editing any workflow file in Mode A, `github-ci` inspects languages, lockfiles, tests, host assumptions, and branching policy, then recommends one of three tiers:

| Tier | Target repositories | Key capabilities wired |
|---|---|---|
| **Lean / Solo** | Small libraries, plugins, single-maintainer tools | Single `ci.yml` (`lint`, `test`, `build` on `ubuntu-24.04`), concurrency cancel, lockfile caching, `actionlint` |
| **Standard Team** | Active team repositories using GitHub Rulesets | Fast lint/typecheck split from tests, always-run `ci-gate` avoiding `paths-ignore` deadlocks, `actionlint` + `shellcheck` + `zizmor`, 40-char SHA pinning, Dependabot for `github-actions` |
| **Hardened / Multi-Target** | Public multi-OS packages, native CLIs, release-coupled docs | Build-once + slim cross-OS consumer smoke, explicit-`paths` native dry-run matrix, reusable `workflow_call` builds, executable workflow unit tests, `merge_group` |

## Avoid the required-check deadlock

Workflow-level `on.pull_request.paths` or `paths-ignore` skips starting the workflow on non-matching PRs (such as documentation-only edits). When GitHub Rulesets require a job from that workflow, PRs stay stuck forever in `Expected — Waiting for status to be reported`.

`github-ci` resolves the deadlock with the **aggregator gate pattern**:

```mermaid
flowchart LR
    C["changes<br/>(path detect)"] --> L["lint<br/>(if code)"]
    C --> T["test<br/>(if code)"]
    L --> G["ci-gate<br/>(if: always())"]
    T --> G
```

Register **only `ci-gate`** as the Required Status Check in GitHub Rulesets (and add `merge_group:` to `on:` if GitHub Merge Queue is enabled). Heavy jobs skip cleanly on docs-only PRs while `ci-gate` still reports `success`.

## Harden workflows and eliminate common CI traps

`github-ci` loads two disclosed references (`security-and-gates.md` and `performance-and-patterns.md`) covering GitHub Actions security and reliability rules:

- **Least-privilege permissions:** Set top-level `permissions: {}` (or `contents: read`), elevate tokens strictly per job, and set `persist-credentials: false` on non-push checkouts.
- **Injection and fork safety:** Run untrusted PRs under `pull_request` (never checking out fork code under `pull_request_target`), pass `${{ ... }}` through `env:` before shell use, and check tag/ref equality in bash because GitHub Actions `==` is case-insensitive.
- **Build-once and artifact reliability:** Compile once, verify exact SHA-256 digests across jobs, set `if-no-files-found: error` and `compression-level: 0` on pre-compressed archives, include `${{ github.sha }}-${{ github.run_attempt }}` in artifact names, pass explicit `GH_REPO` (or `-R`) on checkout-less `gh` CLI jobs, size release artifact retention to cover manual approval delays, and handle immediate upload-to-download lag via downstream `needs:` jobs or bounded retries.
- **Ecosystem caching:** Pair frozen lockfile installs (`--locked`, `npm ci`, `--frozen-lockfile`, `uv sync --frozen`) with `Swatinem/rust-cache` (plus optional `sccache`), `setup-node` (`package-manager-cache: false` on no-install script jobs), `astral-sh/setup-uv`, `setup-go`, or `v`-prefixed `setup-pixi` versions.
- **Live publishing, runner & lint pitfalls:** Balance runner pinning against pool starvation (even rolling `macos-latest` arm64 runners can hit 15-minute acquisition timeouts—decouple matrix builds from downstream staging with multi-day artifact retention so `--failed` reruns reuse passing legs, and set `MACOSX_DEPLOYMENT_TARGET`); avoid lexicographic tag sorting when pinning action SHAs; prefix local tarballs with `./` (`npm publish ./dir/pkg.tgz`, never bare `dir/pkg.tgz`) and rehearse with `--dry-run --offline`; split `publish`, `github-release`, and `deploy-docs` into separate idempotent jobs with generous per-stage propagation deadlines (e.g., ~10 minutes) for multi-stage async registry queues; allow initial `404` and prerelease-only stubs in monotonicity guards; avoid `pipefail` + `grep -q` SIGPIPE and ShellCheck version-drift traps (`A && B || C`); and always run `actionlint` with `shellcheck` on `PATH`.

## Debug failing or flaky workflows (Mode B)

In Mode B, `github-ci` pulls failed logs (`gh run view <id> --log-failed`), classifies the failure (runner mismatch, expression quoting, path/gate deadlock, environment tag policy, artifact visibility race, or registry propagation lag), runs `actionlint` (`shellcheck` on `PATH`) and `zizmor`, and applies structural fixes rather than blind reruns.

## Verify completion

Confirm `actionlint` (with `shellcheck` on `PATH`, run locally or in CI) passes with zero warnings, and confirm `zizmor` and any executable workflow tests pass if enabled. For Mode A, verify all one-time GitHub Settings actions (Rulesets, Required Status Checks, SHA Pinning Enforcement, Environments, `v*.*.*` tag deployment rules) appear in the Human Setup Checklist; for Mode B, confirm the root cause is fixed and re-verified.
