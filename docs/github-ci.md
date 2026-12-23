---
title: Set up GitHub Actions CI with github-ci
description: Use the optional github-ci sub-skill to design, harden, optimize, or debug GitHub Actions workflows, required-check gates, caching, and security linting.
---

# Set up GitHub Actions CI with github-ci

The `github-ci` skill is an optional companion for **GitHub-hosted repositories** that designs, hardens, optimizes (**Mode A**), and debugs (**Mode B**) `.github/workflows/*.yml`. Invoke `github-ci` standalone on any GitHub repository or pair it with [`program-release`](./program-release.md); non-GitHub hosts (GitLab, Forgejo, Bitbucket, or local release scripts) do not require `github-ci`.

*(This file is the repository quick-reference; see the full guide on the [release-skills documentation site](https://obenno.github.io/release-skills/skills/github-ci/).)*

## Prerequisites

Before invoking `github-ci`, confirm these items:

- An AI coding agent with `skills/github-ci` installed in `.agents/skills/` or `~/.agents/skills/` (see [the repository README](../README.md)).
- A local checkout of a GitHub-hosted repository with committed lockfiles (for dependency caching).
- For local workflow verification: `actionlint` with `shellcheck` on `PATH` (otherwise run `actionlint` in CI); `zizmor` is recommended for security scanning.
- For **Mode B** debugging: GitHub CLI (`gh`) installed and authenticated (`gh auth status`) with read access to Actions logs.
- For Standard Team or Hardened tiers: GitHub repository Admin or Maintainer permissions to configure Rulesets, Required Status Checks, SHA Pinning Enforcement, Environments, and Merge Queue.

## Select a CI tier during discovery (Mode A)

`github-ci` inspects your repository's languages, lockfiles, tests, and branching model, then suggests one of three right-sized tiers for confirmation before editing any YAML:

| Tier | Best fit | Typical components |
|---|---|---|
| **Lean / Solo** | Small libraries, plugins, or single-maintainer tools | Single `ci.yml` (`lint`, `test`, `build` on `ubuntu-24.04`), concurrency cancel, lockfile caching, `actionlint` |
| **Standard Team** | Active team repositories with branch rulesets | Split fast lint vs test jobs, path-aware skips behind an always-run `ci-gate`, `actionlint` + `shellcheck` + `zizmor`, 40-char SHA pinning, Dependabot for `github-actions` |
| **Hardened / Multi-Target** | Public multi-OS packages, native CLIs, or release-coupled docs | Build-once + slim cross-OS consumer smoke, explicit-`paths` native dry-run matrix, reusable `workflow_call` builds, executable workflow unit tests, `merge_group` |

## Apply core CI patterns

`github-ci` structures workflows around five principles scaled to the confirmed tier:

1. **Least-privilege permissions:** Set top-level `permissions: {}` (or `contents: read`), elevate tokens strictly per job, pass `persist-credentials: false` on non-push checkouts, use `pull_request` for untrusted fork code, and pass every `${{ ... }}` expression through `env:` before shell use.
2. **Deadlock-free required checks:** Avoid attaching GitHub Rulesets directly to workflows filtered by workflow-level `paths`/`paths-ignore`, which leaves docs-only PRs stuck in `Expected`. Route path-skipped jobs into a lightweight always-run `ci-gate` job (and include `merge_group` when merge queues are enabled).
3. **Build-once artifact handoffs:** Compile and pack once on the primary runner, verify exact SHA-256 digests across jobs, pass `if-no-files-found: error` and `compression-level: 0` on pre-compressed archives, and isolate irreversible publish/release/docs jobs so retries stay safe.
4. **Ecosystem-native caching:** Use frozen lockfile installs (`--locked`, `npm ci`, `--frozen-lockfile`, `uv sync --frozen`) paired with `Swatinem/rust-cache`, `setup-node` cache, `astral-sh/setup-uv`, or `setup-go`.
5. **Static and executable verification:** Validate with `actionlint` (with `shellcheck` on `PATH` so shell quoting inside `run:` blocks is checked), scan with `zizmor`, and unit-test critical inline release guards when warranted.

## Debug failing or flaky workflows (Mode B)

In Mode B, `github-ci` pulls failed job logs (`gh run view <id> --log-failed`), classifies the root cause (runner mismatch, expression quoting, `paths-ignore` deadlock, environment tag policy, artifact visibility lag, or registry CDN propagation lag), runs `actionlint` (with `shellcheck` on `PATH`) and `zizmor`, and applies structural fixes rather than blind reruns.

## Disclosed reference modules

| Reference | Covers |
|---|---|
| [`security-and-gates.md`](../skills/github-ci/references/security-and-gates.md) | Least-privilege permissions, 40-char SHA pinning (avoiding lexicographic tag sorting), fork PR safety, case-sensitive bash ref checks, `ci-gate` aggregator pattern, Rulesets/`merge_group`, Environments & `v*.*.*` tag policies, `actionlint`+`shellcheck` version-drift hygiene + `zizmor`, executable workflow tests |
| [`performance-and-patterns.md`](../skills/github-ci/references/performance-and-patterns.md) | Triggers, runner-pool trade-offs & concurrency, Rust/Node/pnpm/Python `uv`/Go/Pixi caching, build-once smoke architecture, composite actions vs `workflow_call`, checkout-less `gh` `GH_REPO` targeting, artifact visibility retries, `./` npm tarball rehearsal, async registry propagation & `pipefail`/`grep -q` pitfalls |

## Verify completion

Confirm `actionlint` (with `shellcheck` on `PATH`, run locally or in CI) reports zero errors on `.github/workflows/*.yml`, and confirm `zizmor` passes if enabled. For Mode A, verify that every one-time GitHub Settings action (Rulesets, SHA Pinning Enforcement, Environments, Merge Queue) appears in the Human Setup Checklist; for Mode B, confirm the root cause is fixed and verified against logs or workflow tests.
