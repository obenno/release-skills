---
title: Release architecture and faceted profiling
description: How release-skills classifies any software repository using orthogonal facets, scales ceremony to maturity, and keeps GitHub CI optional.
---

`release-skills` replaces fixed release templates with faceted software profiling and progressive disclosure. Every repository starts from source-code evidence, confirms a right-sized profile with the maintainer, and loads only the reference playbooks relevant to its actual targets and hosting setup.

## Faceted software discovery

Modern repositories rarely fit a single label—a Rust repository can ship a native CLI, a WebAssembly npm package, a crate, and a documentation site from one tree. [`program-release`](/release-skills/skills/program-release/) reuses the orthogonal software facets from `obenno/doc-skills` to detect every deliverable without shoehorning projects into fixed buckets:

| Facet group | Program categories detected | Disclosed playbook(s) |
|---|---|---|
| `code-api` | npm/JSR, PyPI, crates.io, Go modules, R/CRAN, Conda/Bioconda, NuGet/Maven | `npm.md`, `other-targets.md` |
| `cli` / `os-installed` | Rust, Go, Zig/C/C++, JS/TS, Python CLIs and system binaries | `cli.md`, optional `cross-platform.md` |
| `gui` | Desktop apps (Tauri, Electron, native), web SPAs, browser and IDE extensions | `desktop.md`, `other-targets.md` |
| `network-api` / `hosted-service` | HTTP/gRPC APIs, OCI containers, VM/systemd services, serverless and edge | `api.md` |
| `multi-target` | Browser JS-bound WASM, WASI Component Model (`wasm32-wasip2`), hybrid suites | `wasm.md` + matching target playbooks |
| `workflow-pipeline` / `container-hpc` | Nextflow, Snakemake, WDL, CWL, Docker, Singularity/Apptainer | `other-targets.md` |
| `config-schema` | Plugins, config schemas, DSLs, agent skills | `other-targets.md` |
| `scientific-method` / `data-artifact` | Golden-fixture validation, pinned datasets/weights, `CITATION.cff`/DOI | `other-targets.md` |

## Platform scope as an explicit choice

Cross-platform native binary matrices carry real maintenance costs (glibc portability floors, macOS notarization, Windows code signing, multi-OS smoke runners). Rather than defaulting every project to cross-platform builds, `program-release` classifies each repository into one of three platform scopes and asks the user to confirm:

- **`platform-agnostic`:** Pure JS/TS, pure Python wheels, or browser WASM built on a single runner; cross-OS smoke runs are added only when path, shell, or process behavior varies across OSes.
- **`single-platform`:** Intentionally OS-specific software (for example, a Linux-only HPC CLI, a Linux container API, a macOS-only native app, or a Windows-only desktop tool).
- **`cross-platform`:** Portable native code targeting multiple operating systems, loading `cross-platform.md` for runner tiers, Linux glibc/`RUNPATH` portability, ELF/Mach-O/PE header checks, and deterministic archiving.

## Scale-adaptive ceremony and host boundary

Release rigor scales with user risk and project maturity across three explicit tiers:

| Tier | Typical projects | Core practices applied |
|---|---|---|
| **Lightweight** | Solo utilities, plugins, agent skills, internal prototypes | Version single source of truth (SSOT) check, clean changelog, smoke test, Git tag, safe rollback rules |
| **Standard** | Public libraries, active team CLIs, web apps, APIs | Deterministic tag-to-channel routing, pre-publish gates (`publint`/`attw`, `oasdiff`/`buf`), OIDC Trusted Publishing, split build/publish jobs |
| **Hardened** | High-trust public binaries, desktop apps, multi-target suites | All-or-nothing matrix barrier, draft-then-publish releases, platform code signing/notarization, `SHA256SUMS` + SBOM + SLSA attestations, multi-distro container smoke |

```mermaid
flowchart TD
    D["Inspect Repo &<br/>git remote -v"] --> P{"Confirm Profile<br/>& Platform Scope"}
    P --> R["program-release<br/>Load Matching Refs"]
    P -. "Hosted on GitHub?<br/>(User opts in)" .-> G["github-ci<br/>Workflows, Gates & Lint"]
    R --> O["Right-Sized Release<br/>Flow & Live Checks"]
    G -.-> O
```

## Release-skills boundaries and trade-offs

`program-release` and [`github-ci`](/release-skills/skills/github-ci/) enforce three deliberate boundaries so automation remains safe across different Git hosts and teams:

- **GitHub CI stays optional:** `program-release` stays host-agnostic across GitHub, GitLab, Forgejo, Bitbucket, and local scripts, suggesting [`github-ci`](/release-skills/skills/github-ci/) only when `git remote -v` points to GitHub.
- **Docs parity delegates cleanly to `doc-skills`:** Release orchestration stays in `program-release`, while doc authoring, Release & Deployed-Docs Parity, and changelog/docs-drift triage delegate to `doc-writing` and `release-notes` when installed (with a lightweight standalone fallback when absent).
- **Options over brittle prescriptions:** Both skills treat tool versions, runner labels, timeout budgets, and shell recipes as starting options and known failure modes to verify against current docs and live platform behavior, rather than locking agents onto recommendations that may go stale.
- **Portal-only steps stay explicit:** Agents cannot create Apple Developer ID certificates, Azure Artifact Signing profiles, store accounts, or registry Trusted Publisher entries on your behalf. Both skills output an exact Human Setup Checklist rather than fabricating secrets or skipping external prerequisites.
- **Immutable history over tag deletion:** Published tags should never be deleted or force-pushed; both skills route incident recovery through yank, deprecation, manifest rollback, or digest revert followed by a patch release.
