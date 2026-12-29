---
name: program-release
description: >-
  Flexible guidance for designing, setting up, auditing, cutting, verifying, or rolling back
  software releases across any program category—libraries and SDKs (npm, PyPI, crates.io, Go, R,
  Conda), CLI tools, desktop and web UIs, browser/IDE extensions, backend APIs and hosted services,
  WebAssembly (browser WASM, WASI), workflow/HPC pipelines, plugins/schemas, scientific/data tools,
  and hybrid multi-target repos. Covers versioning, channels, binary builds, signing, registries,
  and optional GitHub CI integration.
---

# Program Release Engineering

Adaptable, right-sized release guidance for any software project—from lightweight solo tools and plugins to hardened multi-target suites. Scale ceremony to the project's risk, audience, and maturity rather than forcing heavy enterprise machinery where it is not needed.

### Core Release Principles (Scale to Fit)
- **Version SSOT:** Keep Git tags, manifests (`package.json`, `Cargo.toml`, `pyproject.toml`, `tauri.conf.json`, `CITATION.cff`, OpenAPI `info.version`, compiled `--version`), and changelogs aligned before publishing.
- **Channel-pure:** Map channels (`stable`, `rc`, `beta`, `alpha`, `canary`/`nightly`, `vN-lts`) deterministically from tags or branches so prereleases never overwrite `stable`/`latest` for default users.
- **Verify what you ship:** Test the built/packed artifact (not just local source) before irreversible registry or user-facing publication.
- **Least-privilege & safe retries (for automated CI):** Separate untrusted build/test steps from publishing credentials, prefer OIDC Trusted Publishing over long-lived static tokens when available, and split irreversible publish steps so retries are safe.
- **Never rewrite published history:** Avoid deleting or force-pushing published tags; contain incidents via yank/deprecation/pointer rollback and roll forward.
- **Options, not rigid recipes:** Treat tools, runner labels, timeouts, and commands in this skill and its references as options to explore and failure modes to check—verify current ecosystem defaults, runner pools, and registry capabilities rather than locking onto a recorded example that may be outdated.

---

## Step 1: Investigate Codebase, Auto-Suggest & Confirm Scope

Determine the active mode (or run Mode A followed by Mode B for a first release):
- **Mode A — Setup / Audit:** Design, expand (e.g., adding a new OS target or registry), or refine release workflows, build/packaging configs, channels, signing, and publishing paths.
- **Mode B — Cut / Verify / Roll Back:** Run pre-flight checks, tag/publish a release, verify live destinations, or contain a broken release.

### 1.1 Profile the Codebase (Faceted Discovery)
Inspect manifests, entry points, git remotes (`git remote -v`), and existing CI before recommending anything:
1. **Program categories (select all that apply — hybrid repos combine multiple):**
   - **Packages / Libraries / SDKs (`code-api`):** `npm`/JSR, PyPI, crates.io, Go modules, R/CRAN, Conda/Bioconda, NuGet/Maven.
   - **CLI & System Binaries (`cli` / `os-installed`):** Rust, Go, Zig/C/C++, JS/TS, Python CLIs.
   - **Desktop, Web UI & Extensions (`gui`):** Tauri, Electron, native desktop apps, SPAs/static web apps, browser extensions, IDE extensions.
   - **APIs & Hosted Services (`network-api` / `hosted-service`):** HTTP/gRPC services, OCI containers, VM/systemd services, serverless/edge APIs.
   - **WebAssembly & Multi-Target (`multi-target`):** Browser JS-bound WASM, WASI Component Model (`wasm32-wasip2`), multi-runtime suites.
   - **Workflow Pipelines & HPC (`workflow-pipeline` / `container-hpc`):** Nextflow, Snakemake, WDL, CWL, Docker/Singularity/Apptainer.
   - **Plugins, Schemas & Agent Skills (`config-schema`):** Config schemas, DSLs, plugins, agent skills.
   - **Scientific, Data & ML Software (`scientific-method` / `data-artifact`):** Golden-fixture validation, pinned datasets/weights, `CITATION.cff`/DOI archival.
2. **Platform scope:** Classify naturally as `platform-agnostic`, `single-platform`, or `cross-platform` based on OS-specific dependencies, targets, and audience.
3. **Hosting & CI environment:** Check Git remote and existing automation (GitHub, GitLab, Forgejo/Gitea, Bitbucket, local-only, or existing CI).
4. **Maturity & governance:** Branching policy (default: feature → `dev` → `main` unless repo uses trunk/`main`-only), repo visibility (public vs private), docs coupling, and signing/registry readiness.

### 1.2 Auto-Suggest & Ask the User to Choose
Present a concise **Discovery Summary + Recommended Release Profile** right-sized to the project (e.g., *Lightweight*, *Standard*, or *Hardened*), and ask the user to confirm or override any open choice before writing files or cutting tags (skip items already locked by repo config or the user's request):
1. **Deliverables & channels:** Which detected targets ship now, and which channels (`stable`-only vs `canary`/`beta`/`rc`/`stable`; release-coupled vs independent docs).
2. **Platform scope:** `platform-agnostic` vs `single-platform` (OS/arch) vs `cross-platform` (and Linux portability floor only if Linux native binaries are shipped).
3. **Automation & CI host:** Local/manual release script, existing non-GitHub CI, or automated CI. **If the repo is hosted on GitHub**, *suggest* pairing with the optional `github-ci` skill for GitHub Actions CI setup/hardening (never treat `github-ci` as compulsory).
4. **Distribution & trust posture:** Which registries/package managers/stores to enable now vs defer, and signing/attestation level (`unsigned`/minimal vs signed/notarized + OIDC + SBOM/SLSA).

## Step 2: Load Matching Disclosed References

Read **only** the references that match the confirmed profile from Step 1:

| Condition | Reference / Optional Companion |
| :--- | :--- |
| Versioning, branching, channels, orchestrators, OIDC/attestations, or rollback | [`references/channels-and-security.md`](references/channels-and-security.md) |
| **Optional (GitHub-hosted repos only, if user wants CI setup/audit)** | Suggest sibling skill `github-ci` *(not compulsory)* |
| **Optional (docs sync, parity, or release notes, if `doc-skills` is installed)** | Hand off doc authoring/parity to `doc-writing` and changelog/notes drafting to `release-notes` *(degrades gracefully standalone)* |
| Cross-platform native matrix, cross-OS smoke tests, or Linux glibc/`RUNPATH` portability | [`references/cross-platform.md`](references/cross-platform.md) |
| Desktop apps (Tauri v2, Electron, native installers, signing, auto-updaters) | [`references/desktop.md`](references/desktop.md) |
| CLI tools (native/scripted binaries, installers, Homebrew/Scoop/Winget/AUR/`cargo-binstall`) | [`references/cli.md`](references/cli.md) |
| Backend APIs & hosted/self-hosted services (OCI, contracts, digest promotion, DB migrations, serverless) | [`references/api.md`](references/api.md) |
| WebAssembly (browser JS-bound `wasm-bindgen`/`wasm-opt` or WASI `wasm32-wasip2`/`wkg`) | [`references/wasm.md`](references/wasm.md) |
| npm packages (ESM/TS exports, `publint`/`attw`, native `optionalDependencies`, OIDC, dist-tags) | [`references/npm.md`](references/npm.md) |
| Other program types: PyPI/crates.io/Go/R/Conda, web UIs, browser/IDE extensions, workflow/HPC pipelines, plugins/schemas, scientific/data releases | [`references/other-targets.md`](references/other-targets.md) |

---

## Mode A: Setup / Audit Release Flow

Apply only the stages relevant to the confirmed profile and maturity tier:

1. **Version SSOT & Changelog:** Configure version/changelog tooling (`release-please`, Changesets, `release-plz`, `git-cliff`, or lightweight manual bump + script) and a version SSOT check verifying tag == tracked manifests.
2. **Build, Package & Pre-Publish Verification:**
   - Build and smoke-test target artifacts (and release-coupled docs, if any) **before** any irreversible public publish.
   - When a repo ships a docs website, wire its deploy trigger so tag releases never skip a deploy (trigger via release workflow `workflow_call` or both `main` and `v*.*.*` tags, with the Pages environment allowing `v*.*.*`), and assert docs-site version metadata matches the release version.
   - For multi-target/hybrid repos, aim for an **all-or-nothing barrier** and dependency-ordered publish—typically:
     `prepare/verify` → `build & smoke` → `stage checksums/attestations (draft release if hosted)` → `publish core/sub-packages → primary registries/images` → `publish release` → `downstream package managers / updater manifests / release-coupled docs` → `verify live`.
     Adjust this order when dependencies or compliance reverse it (for example, when registry packages bundle copyleft binaries whose Corresponding Source tarball lives on the GitHub Release, consider publishing and anonymously verifying the public source release *before* publishing the binary packages).
   - Split irreversible publish/release/docs steps into separate retry-safe jobs (or idempotent script stages) when automated in CI, and align staged artifact retention with any manual approval window.
3. **Security & Trust (Proportional to Maturity):**
   - Apply least-privilege tokens/OIDC Trusted Publishing, checksums (`SHA256SUMS`), and optional platform signing/attestations/Immutable Releases according to the confirmed trust posture.
   - For GitHub-hosted repos using GitHub Actions, suggest `github-ci` if the user also wants full CI workflow setup, Rulesets, or `actionlint`/`zizmor` hardening.
4. **Dry-Run & Human Setup Checklist:**
   - Run applicable local/CI dry-run checks (pack dry-run, version guard, `actionlint` if GitHub Actions workflows were touched, smoke checks).
   - Output an explicit **Human Setup Checklist** for any one-time external portal steps (registry Trusted Publishers, signing certs/HSM, store accounts, release environments, tap repos, DOI/Zenodo hooks).

---

## Mode B: Cut, Verify, or Roll Back a Release

### B1. Pre-Flight Check
1. Clean working tree on the right branch for the target channel.
2. Version SSOT and changelog match the intended release version.
3. **Docs & release-notes parity:** If `doc-writing` / `release-notes` are installed, run `release-notes` (for changelog + docs-drift triage) and `doc-writing`'s Release & Deployed-Docs Parity check before tagging. Standalone fallback: diff the target version and release changes against `README.md`, shipped per-package READMEs (verifying absolute URLs rather than relative links that 404 on registries, zero stale pre-release/milestone prose, and current `homepage`/`keywords` metadata), license/notice files, runtime fallback messages (ensuring disabled channels are not advertised), docs site pages, pinned install commands (`#vX.Y.Z`), copy-paste prompts, and `website/package.json`.
4. **Tests & new-deliverable readiness:** Confirm test suites and target pre-publish checks pass; if the release introduces a new package, scope/package rename, or platform sub-package, check whether its registry entry, Trusted Publisher bootstrap, and CI environment deployment tag policy (e.g., `v*.*.*`) are ready before tagging.
5. **Confirm before irreversible action:** Show exact version, commit SHA, channel, and destinations to the user and get explicit confirmation before pushing a release tag, publishing to a registry/store, or deploying to production.

### B2. Cut & Live Verification
1. Tag/trigger the release (via CI or local release flow) and wait for **both** the release pipeline and any docs/Pages deploy workflow to succeed for the exact release commit/tag.
2. Verify every enabled destination live: release page/assets + checksums, registry version & dist-tag, package manager/store/updater manifest, deployed service health/digest, and—when a docs site exists—confirm the live site (plus `/llms.txt` and `.md` mirrors if published) serves the new version rather than a stale deploy.

### B3. Incident Containment & Rollback
Avoid deleting or force-pushing published tags; contain using the target-specific guidance in [`references/channels-and-security.md`](references/channels-and-security.md) (deprecate/yank/repoint manifest/revert digest) and roll forward with a patch release.

---

## Completion Criteria

- **Mode A is done when:** The confirmed release profile is implemented cleanly at the right level of ceremony, dry-run checks pass, and any one-time external setup steps are listed explicitly.
- **Mode B is done when:** Every enabled release destination is verified live (or cleanly contained/rolled back with an incident summary).
