---
title: Release software with program-release
description: How to use program-release for faceted repo profiling, setting up or auditing release flows (Mode A), and cutting or rolling back releases (Mode B).
---

`program-release` is the primary skill in `release-skills`, providing scale-adaptive release engineering guidance for single-target and hybrid multi-target repositories. It discovers what your codebase builds, confirms a right-sized profile with you, loads only matching target references, and executes either infrastructure setup (**Mode A**) or a live release and rollback (**Mode B**)—framing recorded tools, runner labels, and patterns as options to explore and pitfalls to check against live ecosystem defaults rather than rigid recipes.

## Prerequisites

Confirm these items before invoking `program-release`:

- `program-release` installed in `.agents/skills/` or `~/.agents/skills/` for a supported AI coding agent (see [Install and run release-skills](/release-skills/getting-started/)).
- `git` installed with a local repository checkout, readable build/packaging manifests, and a configured remote (`git remote -v` detects hosting).
- Target build, packaging, and lint tools (for example, `npm`, `publint`, `cargo`, or `actionlint`) for Mode A dry-run verification.
- For **Mode B** live releases: a clean Git working tree on the authorized branch (`main` for `stable`, `dev` or `release/*` for prereleases), Git remote push/tag write permissions, and configured publishing credentials or OIDC Trusted Publishers.

## Profile the codebase and confirm scope

Every run starts with Step 1 discovery before modifying files or cutting tags (prompt example: *"Use program-release Mode A to profile this repo and suggest a release setup"* or *"Use program-release Mode B to run pre-flight checks for v1.2.0"*):

1. **Detect deliverables and host:** The agent scans manifests, entry points, `git remote -v`, and existing CI to detect all matching program categories (`code-api`, `cli`, `gui`, `network-api`, `multi-target`, `workflow-pipeline`, `config-schema`, `scientific-method`), platform scope (`platform-agnostic`, `single-platform`, or `cross-platform`), and Git hosting.
2. **Confirm the recommended profile:** Review the suggested targets, channels (`stable`-only vs `canary`/`beta`/`rc`/`stable`), docs coupling, registries/package managers, signing posture, and—only if hosted on GitHub—whether to pair with [`github-ci`](/release-skills/skills/github-ci/).
3. **Dispatch matching references:** The agent loads only the files in `skills/program-release/references/` required by your confirmed profile:

| Reference | Loaded when |
|---|---|
| `channels-and-security.md` | Version single source of truth (SSOT), branching, tag-to-channel routing, orchestrators, OIDC, attestations, or rollback |
| `cross-platform.md` | Cross-platform native matrix, cross-OS smoke testing, or Linux glibc/`RUNPATH` portability |
| `desktop.md` | Tauri v2, Electron, native desktop installers, macOS notarization, Azure Artifact Signing, auto-updaters |
| `cli.md` | Native or scripted CLIs, archive contracts, completions, Homebrew/Scoop/Winget/AUR/`cargo-binstall` |
| `api.md` | Multi-arch OCI services, `oasdiff`/`buf` breaking-change gates, digest promotion, expand-and-contract DB migrations, serverless |
| `wasm.md` | Browser JS-bound WASM (`wasm-bindgen-cli`, `wasm-opt`) or WASI Component Model (`wasm32-wasip2`, `wkg`) |
| `npm.md` | ESM/TS `exports`, `publint`, `attw`, shipped README/metadata hygiene, native `optionalDependencies`, `npm trust` CLI & OIDC bootstrap options, scope migrations, multi-stage propagation polling, explicit `--tag` |
| `other-targets.md` | PyPI, crates.io, Go modules, R/CRAN/R-universe, Conda/Bioconda, web UIs, extensions, DAG/HPC pipelines, plugins/skills, scientific/data releases |

## Execute Mode A (setup or audit release flow)

Use Mode A to create or harden release scripts, packaging manifests, channel routing, and publishing workflows:

1. **Lock Version SSOT and changelog:** Configure `release-please`, Changesets, `release-plz`, `git-cliff`, or a lightweight bump script with a version SSOT check verifying tag equality against every tracked manifest (including `website/package.json` when docs are release-coupled).
2. **Wire verify-before-publish ordering:** Build and smoke-test target artifacts (plus release-coupled docs, if any) before any irreversible registry publish. Order live publish steps around real dependencies and compliance constraints—for example, publishing and anonymously verifying a public source release *before* binary registry packages when bundled copyleft Corresponding Source lives on GitHub Releases. Wire docs deployment so tag releases never skip a Pages build (via release workflow `workflow_call` or both `main` and `v*.*.*` tags with `v*.*.*` allowed in the Pages environment).
3. **Apply proportional trust controls:** Configure OIDC Trusted Publishing (zero static tokens where supported), `SHA256SUMS`, and optional platform signing, SBOMs, or Immutable Releases matching your confirmed tier.
4. **Run dry-run checks and emit the Human Setup Checklist:** Execute local or CI dry-run verification (`npm pack --dry-run`, `publint`, version guard tests, `actionlint` if GitHub workflows changed) and list every one-time portal step the agent cannot perform.

For multi-target repositories, Mode A enforces this dependency-ordered release pipeline:

```mermaid
flowchart TD
    subgraph Stage1["Pre-publish barrier"]
        P["1. Prepare &<br/>SSOT Guard"] --> B["2. Build & Smoke<br/>Final Archives"]
        B --> S["3. Stage Sums &<br/>Attestations"]
    end
    subgraph Stage2["Ordered live publish"]
        R["4. Publish Registries<br/>(Dependency Order)"] --> L["5. Publish Release<br/>(Live)"]
        L --> D["6. Pkg Managers,<br/>Updaters & Docs"]
    end
    S --> R
```

## Execute Mode B (cut, verify, or roll back)

Use Mode B when shipping a version or containing an incident:

1. **Pass the pre-flight gate and docs parity check:** Verify a clean working tree on the right branch, aligned Version SSOT and changelog, passing tests and target pre-publish checks, and registry/Trusted Publisher plus CI environment tag-policy readiness for any newly introduced, renamed/scoped, or platform sub-package. When `doc-writing` and `release-notes` from `doc-skills` are installed, hand off changelog/docs-drift triage and Release & Deployed-Docs Parity to them (standalone fallback: diff target version and changes against `README.md`, shipped per-package READMEs with absolute URLs and current metadata, notice/license files, runtime fallback messages, docs pages, install pins, prompts, and `website/package.json`).
2. **Confirm before irreversible action:** Review the exact version, commit SHA, channel, and target destinations presented by the agent before pushing tags or publishing.
3. **Verify live destinations:** Wait for both the release pipeline and any docs/Pages deploy workflow to succeed for the exact release commit/tag, then confirm published release assets and checksums, registry versions and dist-tags (`latest` never overwritten by prereleases), downstream package managers/updaters, deployed service health/digests, and that the live docs site (plus `/llms.txt` and `.md` mirrors) serves the new version.
4. **Contain broken releases safely:** Never delete or force-push published tags. Apply target-specific containment (`npm deprecate` + dist-tag repoint, `cargo yank`, PyPI yank, updater manifest repoint, or OCI `@sha256:` digest revert) and roll forward with a patch release.

## Verify completion

Mode A is complete when dry-run checks pass for every confirmed target and all external portal setup steps are documented. Mode B is complete when every enabled destination verifies live (or an incident is cleanly contained with a written summary).
