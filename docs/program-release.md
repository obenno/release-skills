---
title: Release software with program-release
description: Use the program-release skill to profile any codebase, confirm a right-sized release plan, configure channels and builds, or cut and verify a release.
---

# Release software with program-release

The `program-release` skill guides AI coding agents through designing, setting up, auditing, cutting, verifying, and rolling back software releases across any program category. `program-release` inspects the codebase first, suggests a right-sized profile (*Lightweight*, *Standard*, or *Hardened*), and loads only the reference playbooks matching the confirmed targets—framing tool choices, runner labels, and workarounds as options to explore and failure modes to verify against current ecosystem defaults rather than rigid prescriptions.

*(This file is the repository quick-reference; see the full guide on the [release-skills documentation site](https://obenno.github.io/release-skills/skills/program-release/).)*

## Prerequisites

Before invoking `program-release`, confirm these items in your workspace:

- An AI coding agent with `skills/program-release` installed in `.agents/skills/` or `~/.agents/skills/` (see [the repository README](../README.md)).
- `git` installed with a local repository checkout, readable manifests, and configured remote (`git remote -v` is used to detect hosting).
- Target build, packaging, and lint tools for your stack (for example, `npm`, `cargo`, or `actionlint`) when running dry-run verification.
- For **Mode B** live releases: a clean Git working tree on the authorized release branch, Git remote push/tag write permissions, and completed one-time portal setups (OIDC Trusted Publishers, signing certificates, store accounts, or release environments).
- Optional: the sibling [`github-ci`](./github-ci.md) skill installed if your repository is hosted on GitHub and you want GitHub Actions CI setup alongside releases.

## Choose a workflow mode

`program-release` splits work into two explicit modes so infrastructure changes never accidentally trigger live publishes, and live cuts never skip pre-flight checks.

| Mode | When to use it | Primary outcome |
|---|---|---|
| **Mode A — Setup / Audit** | Bootstrapping release automation, adding channels or signing, or auditing existing release scripts | Right-sized release workflow, version single source of truth (SSOT) check, dry-run validation, and a portal-only Human Setup Checklist |
| **Mode B — Cut / Verify / Roll Back** | Tagging a release, checking live artifacts/registries, or containing a broken version | Pre-flight verification, explicit confirmation before irreversible pushes, live checks, or safe yank/rollback |

Example prompts:
- Mode A: `Use program-release (Mode A) to inspect this repository and suggest a right-sized release setup before editing any files.`
- Mode B: `Use program-release (Mode B) to run pre-flight checks for v1.2.0 and show the release summary before tagging.`

## Run the faceted discovery and release steps

`program-release` follows a two-step discovery gate before modifying files or pushing tags:

1. **Profile the repository across software facets:** The agent scans manifests, entry points, `git remote -v`, and existing CI to identify all active program categories (`code-api` packages/SDKs, `cli`, `gui` desktop/web/extensions, `network-api`/`hosted-service`, `multi-target` WASM/hybrid, `workflow-pipeline`/`container-hpc`, `config-schema` plugins/skills, `scientific-method`/`data-artifact`), platform scope (`platform-agnostic`, `single-platform`, or `cross-platform`), and Git host.
2. **Confirm the auto-suggested Release Profile:** Review the agent's recommended deliverables, channels, platform scope, signing posture, and—only if hosted on GitHub—whether to opt into [`github-ci`](./github-ci.md).
3. **Load matching disclosed references:** The agent reads only the matching sibling files referenced from [`skills/program-release/SKILL.md`](../skills/program-release/SKILL.md), keeping unrelated platforms out of context.
4. **Execute Mode A or Mode B:** Apply the configured setup, dry-run checks, or pre-flight/live verification steps, and review any one-time portal actions (OIDC Trusted Publishers, signing certs, store accounts, release environments) listed in the Human Setup Checklist.

```mermaid
flowchart LR
    S1["1. Faceted Discovery<br/>& Host Detection"] --> S2["2. Confirm Profile<br/>& Platform Scope"]
    S2 --> S3["3. Load Matching<br/>References Only"]
    S3 --> A["Mode A: Setup / Audit<br/>+ Dry-Run Gate"]
    S3 --> B["Mode B: Pre-Flight<br/>-> Cut -> Live Check"]
    S2 -. "GitHub only (optional)" .-> CI["Suggest github-ci"]
```

## Disclosed reference modules

Each reference file under `skills/program-release/references/` loads on demand when its trigger condition matches your confirmed profile:

| Reference | Loaded when |
|---|---|
| [`channels-and-security.md`](../skills/program-release/references/channels-and-security.md) | Versioning SSOT, branching (`dev` to `main`), tag-to-channel routing, orchestrators, OIDC, attestations, or rollback |
| [`cross-platform.md`](../skills/program-release/references/cross-platform.md) | Cross-platform native build matrices, runner trade-offs (`MACOSX_DEPLOYMENT_TARGET`), Linux glibc/`RUNPATH` & Windows PE/DLL/resource traps, hermetic source archives, cross-OS smoke testing |
| [`desktop.md`](../skills/program-release/references/desktop.md) | Desktop apps (Tauri v2, Electron, native installers, macOS notarization, Azure Artifact Signing, auto-updaters) |
| [`cli.md`](../skills/program-release/references/cli.md) | CLI binaries (Rust, Go, Zig/C/C++, JS/TS, Python), archives, completions, Homebrew/Scoop/Winget/AUR/`cargo-binstall` |
| [`api.md`](../skills/program-release/references/api.md) | Backend APIs and hosted services (multi-arch OCI, `oasdiff`/`buf` gates, digest promotion, expand-and-contract migrations) |
| [`wasm.md`](../skills/program-release/references/wasm.md) | Browser JS-bound WASM (`wasm-bindgen-cli`, `wasm-opt`) or WASI Component Model (`wasm32-wasip2`, `wkg` OCI) |
| [`npm.md`](../skills/program-release/references/npm.md) | npm packages (`exports`, `publint`, `attw`, shipped README/metadata checks, native `optionalDependencies` & launcher pitfalls, `npm trust` CLI & headless OIDC bootstrap options, org-scope migrations, prerelease/new-package guards, multi-stage async propagation polling, explicit `--tag`) |
| [`other-targets.md`](../skills/program-release/references/other-targets.md) | PyPI, crates.io, Go modules, R/CRAN/R-universe, Conda/Bioconda, web UIs, browser/IDE extensions, DAG/HPC pipelines, plugins/skills, scientific/data releases |

## Verify completion

Confirm that Mode A ends with passing dry-run checks (such as `npm pack --dry-run`, version SSOT checks, or workflow linting), wires release-coupled docs deploys so tag releases are never skipped, and lists every external portal step. Confirm that Mode B runs docs and release-notes parity before tagging (handing off to `doc-writing` and `release-notes` when installed, or using the standalone fallback) and verifies every enabled destination live—including registry dist-tags, release assets, checksums, and the deployed docs site—without force-pushing or deleting published tags.
