---
title: Research and design notes
description: "Background research behind release-skills: 2026 release engineering standards, cross-platform pitfalls, GitHub Actions CI hardening, and progressive disclosure."
---

`release-skills` distills two engineering research notes under `research/` so maintainers can audit the reasoning behind every rule without loading background notes into active skill context.

## Primary research documents

| Research note | Scope covered | Repository file |
|---|---|---|
| **Program release engineering** | Version single source of truth (SSOT), `dev` to `main` promotion, tag-to-channel routing, OIDC Trusted Publishing (npm, crates.io RFC 3691, PyPI), GitHub Immutable Releases, SLSA attestations, desktop signing (macOS `notarytool`, Azure Artifact Signing), CLI/API/WASM/npm playbooks | [`research/release-best-practices.md`](https://github.com/obenno/release-skills/blob/main/research/release-best-practices.md) |
| **GitHub Actions CI best practices** | Required status check deadlocks (`paths-ignore` vs `ci-gate`), `merge_group`, ecosystem caching (Rust/`sccache`, pnpm, `uv`, Go, Pixi), `actionlint` + `shellcheck` + `zizmor`, SHA pinning, fork PR safety, artifact visibility races, `./` npm tarball rehearsal, registry CDN propagation lag | [`research/github-ci-best-practices.md`](https://github.com/obenno/release-skills/blob/main/research/github-ci-best-practices.md) |

## Skill design architecture

`program-release` and `github-ci` apply progressive disclosure so agent attention stays focused on the active repository instead of loading unrelated ecosystems:

- **Lean spines:** `program-release/SKILL.md` (113 lines) and `github-ci/SKILL.md` (91 lines) hold only universal principles, discovery/confirmation steps, context pointers, and completion criteria.
- **Disclosed references:** Platform- and target-specific mechanics live in sibling `references/*.md` files loaded only when Step 1 discovery confirms they apply.
- **Single source of truth:** Shared cross-OS binary rules (`cross-platform.md`) and shared channel/security rules (`channels-and-security.md`) live in one authoritative file rather than being duplicated across `desktop.md`, `cli.md`, and `npm.md`.
- **Aligned faceted taxonomy:** Program category discovery reuses the four orthogonal facets (`Interaction Surface`, `Output & Rigor`, `Delivery & Runtime`, `Audience`) from [`obenno/doc-skills`](https://github.com/obenno/doc-skills) so documentation and release workflows share one vocabulary.

## Standards and references

Key upstream specifications informing the playbooks include Semantic Versioning 2.0.0, CalVer, Conventional Commits, Keep a Changelog, OpenSSF SLSA, Sigstore/Cosign, Open Container Initiative (OCI), Python PEP 440 and PEP 740, Rust RFC 3691 (crates.io Trusted Publishing), and the Bytecode Alliance WASI Component Model (`wkg`). See [`NOTICE`](https://github.com/obenno/release-skills/blob/main/NOTICE) for full attribution links.
