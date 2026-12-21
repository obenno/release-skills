# Program Release Engineering — 2026 Best Practices Exploration

Research foundation for designing a composable, multi-target **Program Release Skill** covering **Desktop App**, **CLI Tool**, **API Only**, **WASM**, and **npm** (plus hybrid multi-target repositories).

---

## 1. Universal Release Engineering Spine

Every release target shares a non-negotiable core. Target-specific workflows plug into this spine rather than reinventing it.

### 1.1 Versioning & Single Source of Truth (SSOT)
- **Schemes:**
  - **SemVer 2.0.0** (`vMAJOR.MINOR.PATCH` + `-alpha.N` / `-beta.N` / `-rc.N` / `-canary.YYYYMMDD.N`): default for libraries, CLIs, npm, WASM, APIs with compatibility contracts, and versioned desktop apps.
  - **CalVer** (`YYYY.MM.DD` or `YYYY.MM.N`): suitable for rolling SaaS APIs or continuously updated apps without SemVer API contracts.
- **Version SSOT invariant:** Git tag version and every manifest (`package.json`, `Cargo.toml`, `tauri.conf.json`, `pyproject.toml`, OpenAPI `info.version`, compiled `--version` metadata) **must match before any build publishes**. A dedicated CI guard step asserts `tag_version == manifest_version` and fails fast before compiling or publishing.
- **Monorepos:** Choose explicitly between **lockstep** (all packages share one version; simpler mental model for Desktop + CLI + WASM suites) and **independent** (per-package versions via Changesets, `release-please` manifest, or `release-plz`).

### 1.2 Branching & Release Promotion (`dev` → `main`)
Aligned with deliberate release promotion:
- `feature/*` → PR into **`dev`** (shared integration branch; optional automated `canary`/`nightly` prereleases).
- Release preparation → stabilization / RC (`vX.Y.Z-rc.1`) → PR **`dev` → `main`**.
- **`main`** is the release branch: merging to `main` (or pushing a signed/verified `vX.Y.Z` tag on `main`) triggers production `stable` release.
- **Hotfix path:** branch from `main` (or release tag) → PR into `main` → release `vX.Y.(Z+1)` → back-merge/cherry-pick into `dev`.
- **Build-once / immutable-source invariant:** Production releases build exclusively in clean, ephemeral CI runners from an exact commit SHA—never from a developer laptop. For containerized APIs, build **once** and promote the exact immutable digest (`@sha256:...`) across environments.

### 1.3 Release Channels & Tag-to-Channel Routing
Define one canonical channel vocabulary and derive every downstream destination deterministically from the Git tag (never manually toggled ad-hoc):

| Channel | Tag Pattern (SemVer) | Branch Source | GitHub Release | npm `dist-tag` | Desktop Updater | Package Managers | OCI / Docker Tag |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`stable`** | `vX.Y.Z` | `main` | Published (`latest`) | `--tag latest` | `stable/latest.json` / `latest*.yml` | Homebrew, Scoop, Winget, AUR, crates.io, PyPI | `:X.Y.Z`, `:X.Y`, `:X`, `:latest` (prod pins `@sha256:`) |
| **`rc`** | `vX.Y.Z-rc.N` | `dev` or `release/*` | `prerelease: true` | `--tag next` (or `rc`) | `rc/latest.json` or `beta` | Opt-in / none | `:X.Y.Z-rc.N`, `:rc` (staging env) |
| **`beta`** | `vX.Y.Z-beta.N` | `dev` | `prerelease: true` | `--tag beta` | `beta/latest.json` / `beta*.yml` | Homebrew `@beta` / opt-in | `:X.Y.Z-beta.N`, `:beta` |
| **`alpha`** | `vX.Y.Z-alpha.N` | `dev` | `prerelease: true` | `--tag alpha` | `alpha/latest.json` (opt-in) | None | `:X.Y.Z-alpha.N`, `:alpha` |
| **`canary` / `nightly`** | `vX.Y.Z-canary.YYYYMMDD.N` (or rolling tag) | `dev` (scheduled/push) | Rolling prerelease (non-immutable) or artifact | `--tag canary` | `nightly/latest.json` | `--HEAD` / nightly bucket | `:nightly`, `:sha-<short>` |

**Critical cross-ecosystem channel traps:**
1. **`npm publish` defaults to `latest`** even when `package.json` is `1.2.3-beta.1`. Publishing without explicit `--tag <channel>` silently breaks every stable user.
2. **GitHub Releases `make_latest`:** Prereleases must explicitly pass `prerelease: true` and `make_latest: false` so `/releases/latest` never redirects to a beta/RC.
3. **PyPI PEP 440:** `1.2.3-beta.1` maps to `1.2.3b1`, `1.2.3-rc.1` to `1.2.3rc1`; `pip`/`uv` ignore prereleases unless `--pre` is passed.
4. **Immutable Releases vs rolling `nightly` tags:** Do not enable repo-wide immutable releases on a repo that force-moves a mutable `nightly` Git tag; either use timestamped canary tags (`v0.0.0-canary.20261220.1`) or publish nightly builds to a separate bucket/OCI tag.

### 1.4 Supply-Chain Security & Pipeline Hardening (2025–2026 Standard)
1. **Split Build and Publish Jobs:**
   - Build/test jobs run with `permissions: contents: read` and **no** publishing secrets or OIDC write tokens.
   - Publish jobs run in isolated GitHub **Environments** (e.g., `release`, `npm-publish`, `production`) with deployment branch/tag rules, optional required reviewers, and minimal scoped permissions (`id-token: write`, `contents: write`, `attestations: write`, `packages: write` only where needed).
2. **OIDC Trusted Publishing (Zero Long-Lived Static Tokens):**
   - **npm:** Trusted Publishers via GitHub Actions OIDC (requires Node ≥ 22.14 / npm ≥ 11.5.1, `id-token: write`, exact workflow filename match on npmjs.com). Automatically generates Sigstore provenance on public repos without `NPM_TOKEN`.
   - **crates.io:** Trusted Publishing (RFC 3691, live since mid-2025) replaces `CARGO_REGISTRY_TOKEN` with short-lived OIDC tokens.
   - **PyPI:** Trusted Publishers (`pypa/gh-action-pypi-publish`) with automatic PEP 740 attestations.
   - **Cloud / OCI:** GitHub OIDC federation to AWS/GCP/Azure + `GITHUB_TOKEN` for GHCR.
3. **GitHub Immutable Releases + Artifact Attestations + SLSA:**
   - Enable **Immutable Releases** on public/production repos: once published, tags and attached release assets cannot be mutated or deleted, and GitHub automatically creates a verifiable release attestation (`gh release verify` / `gh release verify-asset`).
   - Run `actions/attest-build-provenance` on every release binary/tarball/image (SLSA Build Level 2 out of the box; **SLSA Build Level 3** when executed inside an isolated reusable workflow verified with `--signer-workflow`).
   - Generate SBOMs (SPDX/CycloneDX via `syft`, `docker/build-push-action` `sbom: true`, or `actions/attest-sbom`).
   - Emit `SHA256SUMS` (plus optional Sigstore `cosign` keyless `.bundle` signatures) for every release archive.
4. **Workflow Hygiene:**
   - Pin all third-party GitHub Actions to **full 40-char commit SHAs** with a trailing version comment (`uses: actions/checkout@<sha> # v4.x.x`).
   - Set top-level `permissions: {}` (deny-by-default) and grant permissions strictly per job.
   - Use `persist-credentials: false` on `actions/checkout` in build/test jobs that don't push.

### 1.5 Atomic Draft-Then-Publish Pattern
Especially mandatory with **GitHub Immutable Releases** (once published, you cannot upload missing platform binaries or regenerate `SHA256SUMS`):
1. **`prepare` job:** Validate tag == manifest version, derive channel (`stable`/`rc`/`beta`/`canary`), check changelog entry, create a **draft** GitHub Release.
2. **`build` matrix (parallel):** Compile, sign, smoke-test every target; upload artifacts via workflow artifacts (or attach to the draft release).
3. **`verify-and-stage` job:** Assert **every expected target artifact is present** (no silent matrix drop), generate unified `SHA256SUMS`, generate SLSA provenance attestations & SBOM, build updater manifests (`latest.json` / `latest*.yml`) referencing final download URLs.
4. **`publish` jobs (protected environment):**
   - Publish registries (npm / crates.io / PyPI / OCI) in dependency order (fail-fast before flipping release live, or flip release live before Homebrew/Scoop/Winget which download from GitHub Release URLs!).
   - Flip GitHub Release from `draft: true` → `draft: false` (locks immutable release).
   - Trigger downstream package managers (Homebrew Tap, Scoop, Winget, AUR) that fetch the now-live release URL + SHA-256.
   - Run post-release smoke verification (HTTP 200 on release assets & updater manifests, `gh release verify`, registry availability, docs/homepage URL sync).

### 1.6 Release Automation Tool Selection

| Tool | Version Trigger | Human Approval Gate | Multi-Channel (`dev`→`main`) | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **`release-please`** | Conventional Commits | Yes (Release PR merge) | Separate config/branch manifests for prerelease vs `main` | Single/polyglot repos (Go, Rust, Node, Python, Desktop) wanting low-ceremony PR review |
| **`Changesets`** | Explicit `.changeset/*.md` files | Yes ("Version Packages" PR) | `changeset pre enter <tag>` / `pre exit` | JS/TS monorepos & npm packages needing curated human-written changelogs & workspace dep graph bumps |
| **`release-plz`** | Conventional Commits + `cargo-semver-checks` | Yes (Release PR merge) | Branch/prerelease config | Rust workspaces (automatically detects SemVer breaking API changes in crates!) |
| **`semantic-release`** | Conventional Commits | No (push-to-publish CD) | Native multi-branch (`main`, `beta`, `next`, `alpha`) | Teams wanting zero-touch continuous delivery across channels |
| **`git-cliff`** | Conventional Commits | Manual/scripted | Pairs with any tag-triggered workflow | Standalone changelog & release-notes generator (great with custom release workflows) |

### 1.7 Rollback, Yank & Incident Playbook
- **Never delete or force-push a published tag** (breaks Immutable Releases, Go Module Proxy checksum DB, Cargo lockfiles, and downstream mirrors).
- **Roll forward** with `vX.Y.(Z+1)` as the default recovery path.
- **Immediate containment by target:**
  - **npm:** `npm deprecate pkg@X.Y.Z "reason"` + `npm dist-tag add pkg@X.Y.(Z-1) latest` (avoid `npm unpublish` except severe security/legal emergencies within 72h).
  - **crates.io:** `cargo yank --version X.Y.Z` (prevents new lockfiles resolving it without breaking existing `Cargo.lock`).
  - **PyPI:** Yank release via PyPI API/UI (never delete/re-upload same version).
  - **Desktop auto-updater:** Point channel manifest (`stable/latest.json` / `latest*.yml`) back to previous known-good version (or ship immediate patch `vX.Y.(Z+1)`).
  - **API / OCI:** Revert GitOps/deployment manifest to previous immutable `@sha256:...` digest (safe because DB migrations follow expand-and-contract).
  - **GitHub Releases:** Mark broken release notes with a prominent `[!WARNING]` notice and point `latest` to the hotfix release.

---

## 2. Target Deep Dive: Desktop App

Covers **Tauri v2**, **Electron** (`electron-builder` / Electron Forge), and native desktop apps (Qt/Swift/Rust/C++).

### 2.1 Build Matrix & Runner Pitfalls (2026)
| Platform | Target(s) | Recommended GitHub Runner | Formats | Key Gotchas |
| :--- | :--- | :--- | :--- | :--- |
| **macOS** | `aarch64-apple-darwin`, `x86_64-apple-darwin` (or Universal) | **`macos-15`** (arm64) — cross-compile `x86_64` from arm64 | `.dmg`, `.app.tar.gz` (updater), `.pkg` (enterprise) | **`macos-13` retired Dec 2025**; `macos-15-intel` is a bridge until Fall 2027. Cross-compiling `x86_64-apple-darwin` on `macos-15` is faster and future-proof. |
| **Windows** | `x86_64-pc-windows-msvc` (+ `aarch64-pc-windows-msvc`) | `windows-latest` (`windows-2022` / `windows-2025`) | NSIS `.exe` (preferred for auto-update UX) + WiX `.msi` (enterprise GPO) | WebView2 bootstrapper vs fixed runtime (Tauri); SmartScreen requires code signing. |
| **Linux** | `x86_64-unknown-linux-gnu` (+ `aarch64-unknown-linux-gnu`) | **`ubuntu-22.04`** (NOT `ubuntu-24.04`!) | `.AppImage`, `.deb`, `.rpm`, Flatpak | Building on newer Ubuntu links against newer `glibc` (2.39+), crashing on Debian 12 / Ubuntu 22.04 / RHEL 9. Always build on the oldest supported LTS glibc floor! |

### 2.2 Code Signing & Notarization
- **macOS (Mandatory for Gatekeeper + Auto-Updater):**
  - Requires **Apple Developer ID Application** certificate (`.p12` imported into an ephemeral CI keychain, deleted after job), **Hardened Runtime** (`--options runtime`), and an **Entitlements** `.plist`.
  - Notarize with **`xcrun notarytool`** using **App Store Connect API Key** (`APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_ID` — preferred over personal Apple ID + app-specific password for team CI) and **staple** the ticket (`xcrun stapler staple`) so offline installs verify.
  - Note: Unsigned macOS apps fail Gatekeeper ("is damaged and can't be opened") AND break Squirrel.Mac / Tauri auto-updates.
- **Windows (Cloud HSM Standard):**
  - Since CA/B Forum FIPS 140-2 Level 2 rules eliminated raw `.pfx` export for new OV/EV certs, use **Azure Artifact Signing** (formerly Azure Trusted Signing) via OIDC/service principal, or **SignPath** (free tier for eligible OSS), DigiCert KeyLocker, or SSL.com eSigner.
  - **Tauri v2:** Configure `bundle.windows.signCommand` using `dotnet tool install -g --prerelease sign` (`sign code artifact-signing ... %1`) to sign both the inner `.exe` and the NSIS/MSI installer.
  - **Electron:** Integrate Azure Artifact Signing via `electron-builder` custom `sign` script / `jsign` or Microsoft's signing CLI.
- **Graceful Degradation (Early / Unsigned OSS Mode):**
  - Support an explicit `SIGNING_MODE=unsigned` fallback in workflows so open-source projects can ship early before acquiring Apple/Windows certs, while emitting clear release-note advisories (`xattr -cr` / Homebrew `--no-quarantine` / SmartScreen warning) and leaving signing hooks ready to activate purely by setting repository secrets.

### 2.3 Auto-Updater & Multi-Channel Architecture
- **Tauri v2 (`tauri-plugin-updater`):**
  - Cryptographic Ed25519 signing (`tauri signer generate`) — `pubkey` embedded in `tauri.conf.json`, `TAURI_SIGNING_PRIVATE_KEY` (+ optional password) stored in CI release environment secrets.
  - Partition updater manifests by channel on CDN/GitHub Pages/S3 (or dynamic endpoint):
    - `https://releases.example.com/<app>/stable/latest.json`
    - `https://releases.example.com/<app>/beta/latest.json`
    - `https://releases.example.com/<app>/nightly/latest.json`
  - App selects endpoint at runtime from user's channel preference; **never** overwrite `stable/latest.json` during a prerelease build.
- **Electron (`electron-updater`):**
  - Generates `latest.yml`, `latest-mac.yml`, `latest-linux.yml` (plus `.blockmap` for differential updates).
  - Prerelease builds emit `beta.yml` / `alpha.yml` matching `autoUpdater.channel` in client code.
- **Store vs Direct Builds:**
  - Mac App Store, Microsoft Store, Flathub, and Snapcraft **prohibit** self-updating binaries; gate the auto-updater plugin behind a compile-time/build-profile flag (`--no-default-features` / `STORE_BUILD=true`) for store packages.

### 2.4 Desktop Distribution Channels
- **Direct:** GitHub Releases (`.dmg`, `.exe`, `.msi`, `.AppImage`, `.deb`, `.rpm`) + auto-updater manifest.
- **macOS Package Manager:** **Homebrew Cask** (auto-updated via `brew bump-cask-pr` or custom `homebrew-tap` Cask formula).
- **Windows Package Manager:** **Winget** (`winget-releaser` / `winget-pkgs` PR).
- **Linux Stores:** **Flathub** (sandboxed, distro-agnostic — preferred over Snap for most OSS apps) and/or **Snapcraft**, plus `.deb`/`.rpm` repos (Cloudsmith / GitHub Pages APT repo).

---

## 3. Target Deep Dive: CLI Tool

Covers **Rust**, **Go**, **Zig/C/C++**, **JS/TS (Node/Bun/Deno)**, and **Python** CLIs.

### 3.1 Cross-Compilation, Linking & Build Optimization
- **Standard 6-to-8 Target Matrix:**
  - `x86_64-unknown-linux-gnu` (built on `ubuntu-22.04` or `cargo-zigbuild` targeting `glibc 2.17`/`2.28`)
  - `x86_64-unknown-linux-musl` (fully static binary for Alpine / scratch containers)
  - `aarch64-unknown-linux-gnu` & `aarch64-unknown-linux-musl`
  - `aarch64-apple-darwin` & `x86_64-apple-darwin` (cross-compiled on `macos-15`)
  - `x86_64-pc-windows-msvc` (+ `aarch64-pc-windows-msvc` where toolchain supports it)
- **Language-Specific Best Practices:**
  - **Rust:** `[profile.dist]` / `[profile.release]` with `lto = "thin"` (or `true`), `codegen-units = 1`, `strip = "symbols"`; consider `cargo-zigbuild` for portable Linux glibc linking without heavy Docker containers. Embed version/SHA at build time (`CARGO_PKG_VERSION` + `GIT_SHA`).
  - **Go:** `CGO_ENABLED=0`, `-trimpath`, `-ldflags="-s -w -X main.version={{.Version}} -X main.commit={{.ShortCommit}} -X main.date={{.Date}}"` for reproducible static binaries.
  - **JS/TS CLI:** Prefer either pure JS npm `bin` OR native-binary wrapper via `optionalDependencies` (`os`/`cpu`/`libc`, see §6.2) — **never** download binaries inside a `postinstall` script (breaks offline/corporate proxies, triggers supply-chain scanners). For single-file executables without Node runtime, `bun build --compile` or `deno compile`.
  - **Python CLI:** Distribute standard wheels + sdist on PyPI for `uv tool install <pkg>` / `uvx <pkg>` / `pipx install <pkg>`; only reach for standalone binaries (PyApp, Nuitka, PyInstaller) when end users cannot have Python/uv.

### 3.2 Orchestration Tooling Decision
- **`dist` (Axo / `cargo-dist`):** Best turnkey choice for **Rust** (and JS/TS) CLIs — generates GitHub Actions workflows, target matrices, shell/PowerShell/MSI/Homebrew/npm installers, and `cargo-binstall` compatibility.
- **`GoReleaser v2`:** Gold standard for **Go** and strong polyglot option (Go, Rust, Zig, Python, TS) — single `.goreleaser.yaml` covering archives, `nfpm` (`.deb`/`.rpm`/`.apk`), Homebrew, Scoop, Winget, AUR, Docker/GHCR, Cosign, and SBOMs.
- **Custom GitHub Actions Matrix:** Best when the repo is **hybrid multi-target** (e.g., CLI + WASM + npm + Docs in one pipeline) or needs custom signing/attestation/smoke-test orchestration.

### 3.3 Archive Layout, Metadata & Signing
- **Canonical Archive Naming:** `<tool>-<version>-<target>.tar.gz` (macOS/Linux) and `<tool>-<version>-<target>.zip` (Windows).
- **Archive Contents:** Binary + `LICENSE` + `README.md` + `CHANGELOG.md` + pre-generated **shell completions** (`completions/<tool>.bash`, `_<tool>`, `<tool>.fish`, `<tool>.ps1`) + **man pages** (`man/<tool>.1`).
- **Signing & Verification:**
  - Always publish `SHA256SUMS` + GitHub Artifact Attestation (`actions/attest-build-provenance`) / Cosign keyless signature.
  - **macOS CLI binaries:** Apple Silicon enforces valid code signatures (at minimum ad-hoc, automatically applied by modern linkers). For downloaded archives not installed via Homebrew, **Developer ID signing + notarization** avoids Gatekeeper quarantine friction.
- **Pre-Publish Smoke Test:** Every matrix job executes `<binary> --version` and `<binary> --help` on native runners (or via QEMU/Rosetta) and asserts the output matches the exact release version before uploading!

### 3.4 CLI Distribution Channels
| Channel | Platform | Update Mechanism | Notes |
| :--- | :--- | :--- | :--- |
| **GitHub Releases** | All | Draft → Publish | Canonical upstream source of truth for all downstream channels |
| **Shell / PowerShell Installer** | Unix / Windows | `curl -LsSf ... \| sh` / `irm ... \| iex` | Must verify SHA-256 checksum, respect `XDG_BIN_HOME`/`~/.local/bin`, support `--version` / `CHANNEL=` and non-interactive CI mode |
| **Homebrew Tap** (`homebrew-<tap>`) | macOS / Linux | Automated commit/PR updating `Formula/<tool>.rb` | Include `generate_completions_from_executable` or install bundled completions + man pages + `test do` block |
| **Scoop Bucket** | Windows | Automated manifest JSON update (`autoupdate` or CI push) | Great zero-elevation Windows channel |
| **Winget** | Windows | `winget-releaser` PR to `microsoft/winget-pkgs` | Official Windows package manager; supports portable `.zip` and `.msi`/`.exe` |
| **Cargo / `cargo-binstall`** | Rust users | crates.io OIDC publish + `[package.metadata.binstall]` in `Cargo.toml` | Lets Rust users install prebuilt binaries in seconds instead of compiling from source |
| **PyPI (`uvx`/`pipx`)** | Python users | PyPI OIDC Trusted Publishing | Zero-friction install for Python ecosystems |
| **AUR (`<tool>-bin`)** | Arch Linux | Automated `PKGBUILD` + `.SRCINFO` push | Use `-bin` suffix for prebuilt binaries |
| **Linux Native (`.deb`/`.rpm`)** | Debian/Ubuntu/RHEL | `nfpm` + GitHub Releases or Cloudsmith/Pages APT/RPM repo | Ideal for server/CI CLIs |
| **OCI Image (`ghcr.io`)** | CI / Containers | Multi-arch `FROM scratch` / distroless container | Lets CI users run `docker run --rm ghcr.io/org/tool:v1.2.3` |

---

## 4. Target Deep Dive: API Only

Covers containerized HTTP/gRPC microservices, bare-metal/VM API binaries, and serverless/edge APIs.

### 4.1 Release Artifacts
- **Containerized API (Primary Pattern):**
  - Multi-arch OCI Image Index (`linux/amd64`, `linux/arm64`) built via `docker/build-push-action` (Buildx).
  - Hardened minimal runtime image: `FROM scratch`, `gcr.io/distroless/static-debian12:nonroot`, or Chainguard/Wolfi distroless; **non-root UID**, read-only rootfs compatible, zero shell/package-manager bloat.
  - Standard **OCI Labels** (`org.opencontainers.image.source`, `.revision`, `.version`, `.created`, `.licenses`) for GHCR repository linking and auditability.
  - Built-in supply chain metadata: `provenance: mode=max`, `sbom: true`, signed via **Sigstore Cosign** keyless (OIDC) + attached `in-toto` attestations, vulnerability scanned via Trivy/Grype (fail on critical/fixable high CVEs).
- **VM / Bare-Metal API:** Static binary (Go/Rust) + `.deb`/`.rpm` via `nfpm` + hardened `systemd` unit file (`DynamicUser=yes`, `NoNewPrivileges=yes`, graceful `SIGTERM` drain).
- **Serverless / Edge API:** Immutable versioned deployments with traffic aliases (Cloudflare Workers Versions + gradual rollout, AWS Lambda immutable versions + weighted aliases, Cloud Run revisions + tagged traffic splits).

### 4.2 API Contract & Schema Governance (Pre-Build Gate)
API releases ship **two** products: the running service AND its external contract.
- **Breaking-Change Gates (fail PR / block non-major release):**
  - **REST / OpenAPI 3.x:** `oasdiff breaking <prev-spec> <new-spec>` + `oasdiff changelog` for release notes.
  - **gRPC / Protobuf:** `buf breaking --against '.git#tag=<prev-tag>'` + `buf lint`.
  - **GraphQL:** GraphQL Inspector breaking schema diff.
- **Contract Artifacts:** Publish versioned `openapi.json`/`openapi.yaml` (or Protobuf Buf Schema Registry push) alongside the release, and trigger downstream generated SDK updates if applicable.

### 4.3 Channels, Digest-Locked Promotion & Zero-Downtime Rollout
For API-only services, **channels map to deployment environments and traffic rings**:
1. **Build Once:** On merge to `dev` / tag creation, build, scan, sign, and attest the multi-arch OCI image once. Record its immutable digest `ghcr.io/org/api@sha256:<digest>`.
2. **Tagging Convention:**
   - Immutable: `:sha-<short>`, `:X.Y.Z` (never re-tag in prod!)
   - Convenience rolling tags: `:X.Y`, `:X`, `:latest`, `:beta`, `:nightly` (for humans/dev only; **production orchestrators pin `@sha256:...`**).
3. **Environment Promotion Gate:**
   - `dev` / preview (auto-deploy on `dev` push) → `staging` / canary (auto-deploy RC digest + integration & load smoke suite) → `production` (protected GitHub Environment approval + `cosign verify` / Kyverno admission check + digest bump in GitOps repo).
4. **Database Migration Safety (Expand-and-Contract):**
   - Separate migration job runs **before** new pods roll out (or as a pre-deploy hook) and must be **backward-compatible** with the currently running `N-1` API version.
   - Destructive column drops/renames happen in a subsequent release *after* `N-1` is fully retired—guaranteeing instant rollback by reverting the image digest.
5. **Runtime Observability & Rollback Contract:**
   - Expose `/healthz` (liveness), `/readyz` (readiness, checks dependencies without cascading failure), and version/SHA metadata (startup log + Prometheus `build_info` metric + optional admin header/endpoint).
   - Canary rollout (e.g., 5% → 25% → 100%) with automated error-rate / p99 latency abort & rollback to previous `@sha256:` digest.

---

## 5. Target Deep Dive: WASM

WebAssembly has **two fundamentally different release targets** in 2026. The skill must branch cleanly between them rather than conflating them.

### 5.1 Sub-Type A: Browser / Universal JS-Bound WASM (`wasm32-unknown-unknown`)
Used for compute libraries, parsers, codecs, scientific/crypto kernels, and web apps shipped to browsers/Node/Deno/Bun/Workers.

- **Tooling Reality (2025–2026):**
  - The legacy `rustwasm` GitHub org was archived/sunset. `wasm-bindgen` (and `wasm-pack`) moved to new maintainers and remain functional, **but** for production npm libraries with custom multi-entry exports, zero-dependency cleanliness, and full control over `package.json`, a **direct pipeline** (`cargo build --target wasm32-unknown-unknown --release` → `wasm-bindgen-cli` → `wasm-opt`) is preferred over `wasm-pack`.
  - For full Rust web apps/SPAs (Leptos, Yew, Dioxus), use **Trunk** or **Vite (`vite-plugin-wasm`)**.
- **Build & Optimization Pipeline:**
  - Rust release profile: `opt-level = "z"` or `"s"` (or `3` for perf-critical kernels), `lto = true`, `codegen-units = 1`, `panic = "abort"`.
  - Pin **`wasm-bindgen-cli`** in CI to the **exact** version resolved in `Cargo.lock` (mismatched versions abort immediately!).
  - Run **`wasm-opt`** (Binaryen) with `-Oz` / `-O3` AND explicit feature flags **`--enable-bulk-memory --enable-nontrapping-float-to-int`** (required because Rust ≥ 1.82 enables these WASM target features by default, which causes older `wasm-opt` builds to fail!).
  - Track compressed `.wasm` size budget (gzip & brotli) in CI to catch accidental bloat regressions.
- **Packaging, Entry Points & Runtime Compatibility:**
  - Prefer `--target web` (ESM + `WebAssembly.instantiateStreaming` with `new URL('./pkg_bg.wasm', import.meta.url)`) wrapped in clean ESM entry points via `package.json` `"exports"` (`browser`, `node`, `worker`, `default`), plus an explicit `init(wasmBytesOrUrl)` escape hatch for custom bundlers, Cloudflare Workers, and strict CSP environments.
  - **SIMD / Threads (Optional Dual Builds):** Ship a baseline `.wasm` alongside an optional `-simd.wasm` selected via runtime feature detection. If using WASM threads (`SharedArrayBuffer` + atomics), document mandatory cross-origin isolation headers (`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`).
  - **Hosting & Security Contract:** Document `Content-Type: application/wasm`, CSP `'wasm-unsafe-eval'`, SHA-256 integrity checks for fetched `.wasm` assets, and pre-compressed `.wasm.gz`/`.wasm.br` proxy rules (e.g. disabling double-gzip in Nginx).
- **Distribution Channels:**
  - Primary: **npm** (follows all §6 npm validation, OIDC Trusted Publishing, and `--tag` channel rules).
  - Secondary: **GitHub Releases** tarball (`.wasm` + JS glue + `.d.ts` + `SHA256SUMS` + attestation) for non-npm / CDN / vendored consumers.
  - Verify CDN resolution (`esm.sh` / `jsDelivr`) if advertised in docs.

### 5.2 Sub-Type B: WASI Preview 2 / Component Model (`wasm32-wasip2` + WIT)
Used for server-side plugins, edge workloads (Wasmtime, wasmCloud, Spin/Fermyon, Fastly), and polyglot components.

- **Build Pipeline:** Compile with `cargo build --target wasm32-wasip2 --release` (or `cargo-component` / `jco` / TinyGo `wasip2`) → optimize/validate component via `wasm-tools validate` and `wasm-opt`.
- **Interface Versioning:** Version WIT packages strictly with SemVer (`namespace:pkg@X.Y.Z`) and check WIT interface compatibility before release.
- **OCI Distribution (`wkg` / `wasm-pkg-tools`):**
  - Push components and WIT packages directly to OCI registries (GHCR, Docker Hub, `wa.dev`) using **`wkg publish`** / **`wkg oci push ghcr.io/<org>/<pkg>:X.Y.Z component.wasm`**.
  - Sign OCI Wasm artifacts with **Sigstore Cosign** (keyless OIDC) + attach SBOM/provenance identically to container images.
  - Also attach the `.wasm` component + WIT bundle + `SHA256SUMS` to the GitHub Release for offline/direct consumers.

---

## 6. Target Deep Dive: npm Package

Covers pure JS/TS libraries, dual/ESM packages, CLI-via-npm, WASM-backed npm packages, and native N-API / prebuilt binary wrappers.

### 6.1 Package Anatomy & Pre-Publish Validation Gates
- **`package.json` Must-Haves:**
  - `"type": "module"` (ESM-first; only ship CJS dual output if downstream CommonJS consumers strictly require it).
  - Strict **`"exports"`** map: put `"types"` **first** inside every conditional export object (`{ "types": "./dist/index.d.ts", "import": "./dist/index.js" }`).
  - Explicit **`"files"`** allowlist (e.g., `["dist", "README.md", "LICENSE", "NOTICE"]`) so tests, CI configs, `website/`, fixtures, or `.env` files can never leak into tarballs.
  - Complete metadata: `"repository"` (must match GitHub repo URL exactly for npm provenance!), `"homepage"`, `"bugs"`, `"engines"`, `"sideEffects"`, `"license"`.
- **Mandatory 4-Step Pre-Publish Gate (runs in CI before publish):**
  1. **Tarball Inventory Check:** `npm pack --dry-run --json` (assert exact allowed file list and tarball size limit).
  2. **`publint --strict`:** Verifies `exports`, `main`, `module`, `types`, `bin` against actual packed tarball files.
  3. **`attw --pack` (`@arethetypeswrong/cli`):** Verifies `.d.ts` resolution across `node10`, `node16` (ESM/CJS), and `bundler`.
  4. **Clean-Room Smoke Install:** Pack `.tgz`, install into an isolated `/tmp` project outside the monorepo (no workspace hoisting!), execute ESM `import`, CJS `require` (if dual), `tsc --noEmit`, and CLI `--version` (if `bin`).

### 6.2 Native Binary / N-API Wrapper Packages
For npm packages backed by compiled Rust/Go/C++ binaries or `napi-rs` addons (like `esbuild`, `biome`, `swc`, `oxc`):
- **Use platform-specific `optionalDependencies` — NEVER `postinstall` downloads.**
- Each platform package (`@scope/pkg-darwin-arm64`, `@scope/pkg-darwin-x64`, `@scope/pkg-linux-x64-gnu`, `@scope/pkg-linux-x64-musl`, `@scope/pkg-win32-x64-msvc`, etc.) declares exact **`"os"`**, **`"cpu"`**, and **`"libc"`** (`"glibc"` / `"musl"` on Linux) fields in its `package.json`.
- **Publish Order Invariant:** Publish all platform binary packages **first**, wait/verify registry availability, then publish the root meta-package referencing exact pinned versions in `"optionalDependencies"`.
- **npm 11.x Caveat:** Modern npm versions have known lockfile edge cases with `optionalDependencies` across OSes (e.g., lockfile generated on macOS installed on Linux CI). Emit a clear runtime error message naming the missing platform package and workaround (`rm -rf node_modules package-lock.json && npm install`), and verify clean installs across Linux + macOS + Windows in CI.

### 6.3 Publishing & Channel Discipline (2025–2026)
- **OIDC Trusted Publishing (Primary Method):**
  - Configure Trusted Publisher on `npmjs.com` → Package Settings (GitHub org/user, repo, exact workflow filename, optional GitHub Environment e.g. `npm-publish`).
  - Workflow uses Node ≥ 22.14 / npm ≥ 11.5.1, `permissions: { contents: read, id-token: write }`, and runs `npm publish --access public --tag <channel>` with **no `NPM_TOKEN`**.
  - Automatic Sigstore provenance is attached on public repositories (verify via `npm audit signatures`).
  - *Bootstrap note:* First-ever publish of a brand-new npm package requires either an initial manual/token publish or creating the package placeholder first so Trusted Publisher settings exist on npmjs.com.
- **Explicit `--tag` Channel Enforcement:**
  - Always derive `DIST_TAG` from the SemVer tag in CI:
    - Stable (`1.2.3`) → `--tag latest`
    - Prerelease (`1.2.3-beta.1`) → `--tag beta` (never omit `--tag`!)
    - Maintenance branch (`1.x` while `2.x` is latest) → `--tag v1-lts` (never overwrite `latest` with an older major!).
- **Monorepos & Additional Registries:**
  - Use **Changesets** (`changesets/action`) or `pnpm publish -r --no-git-checks` for topological multi-package publishing.
  - Optional: **JSR** (`npx jsr publish` with OIDC) for TS-native Deno/Node/Bun consumers, or **GitHub Packages** (`npm.pkg.github.com`) for private org distribution.

---

## 7. Hybrid / Multi-Target Repositories

Many real-world projects combine targets (e.g., Rust core → **CLI + WASM + npm**; or **Desktop App + Companion API**; or **CLI + npm wrapper**).

### Composable Pipeline Ordering Invariant
```mermaid
flowchart LR
    A["1. Prepare & Guard<br/>(Version SSOT, Channel,<br/>Contract/SemVer Check,<br/>Draft GH Release)"] --> B["2. Parallel Build & Sign<br/>(Desktop / CLI / API /<br/>WASM / npm Matrix)"]
    B --> C["3. Verify & Attest<br/>(All Targets Present,<br/>Smoke Tests, publint/attw,<br/>SHA256SUMS, SBOM, SLSA)"]
    C --> D["4. Dependency-Ordered Publish<br/>(Native Sub-Pkgs -> npm/crates/PyPI,<br/>OCI Push+Sign, Draft -> Live GH Release)"]
    D --> E["5. Downstream Channels & Sync<br/>(Homebrew, Scoop, Winget, AUR,<br/>Updater Manifests, Docs/Homepage URLs)"]
    E --> F["6. Post-Release Smoke<br/>(gh release verify, Registry Pull,<br/>Updater HTTP 200)"]
```

**Hard Multi-Target Rules:**
1. **All-or-nothing pre-publish barrier:** Every target must pass build, signing, and smoke tests **before** *any* irreversible public registry publish runs.
2. **Strict dependency ordering:**
   - Core libraries / native platform sub-packages publish **before** wrapper/root packages.
   - GitHub Release transitions from `draft` → `published` **before** Homebrew/Scoop/Winget/AUR jobs fetch its archive URLs and SHA-256 hashes.
   - Updater manifests (`latest.json` / `latest*.yml`) publish **last** (only after every platform binary URL returns HTTP 200!).
3. **One Version, Explicit Target Matrix:** Maintain a single release manifest/matrix declaring which targets participate in which channels (e.g., `nightly` builds CLI + WASM + npm `canary`, while `stable` also updates Homebrew, Winget, crates.io, and Desktop stores).

---

## 8. Designing the Skill (`writing-for-agents` Analysis)

Applying `writing-for-agents` principles so the resulting skill is crisp, high-signal, low-variance, and avoids sprawl:

### 8.1 Information Hierarchy & Progressive Disclosure
Putting all 5 targets + security + channels into a single `SKILL.md` would create ~600+ lines of sprawl where attention thins across irrelevant targets (e.g., a pure npm repo reading Tauri macOS notarization steps).

**Recommended Layout (Progressive Disclosure by Target Branch):**
```text
program-release/                  # (or release-engineering/)
├── SKILL.md                      # Lean spine (~120–160 lines):
│                                 #   - Trigger branches (frontmatter description)
│                                 #   - Phase 1: Profile repo & target types
│                                 #   - Phase 2: Lock version SSOT, branching & channel matrix
│                                 #   - Phase 3: Context pointers -> load ONLY matching references/
│                                 #   - Phase 4: Implement workflows, packaging & gates
│                                 #   - Phase 5: Hard completion criteria & dry-run audit
└── references/
    ├── channels-and-security.md  # Always loaded when setting up channels, OIDC, SLSA, Immutable Releases, rollback
    ├── desktop.md                # Loaded ONLY for Desktop App (Tauri v2 / Electron / Native)
    ├── cli.md                    # Loaded ONLY for CLI Tool (Rust / Go / JS / Python)
    ├── api.md                    # Loaded ONLY for API Only (OCI / VM / Serverless / Contracts)
    ├── wasm.md                   # Loaded ONLY for WASM (Browser JS-bound & WASI Component Model)
    └── npm.md                    # Loaded ONLY for npm Package (TS/JS / native optionalDependencies / OIDC)
```

### 8.2 Key Skill Design Decisions to Confirm Before Drafting
1. **Skill Name & Invocation:**
   - Recommended: **model-invoked** skill named `program-release` (or `release-pipeline`), so the agent activates it whenever setting up release builds, binary matrices, channels, signing, or publishing workflows (and user can also invoke `/program-release` directly).
   - Distinct from existing `release-notes` (changelog prose) and `create-release-checklist` (R package release issue).
2. **Scope of Actions:**
   - Should the skill cover **both**:
     - **(A) Setting up / auditing release infrastructure** (CI workflows, packaging configs, signing hooks, channel routing, package manager manifests, OIDC setup guide), AND
     - **(B) Executing / cutting a release** (pre-flight checks, tagging, dry-run validation, post-release verification, rollback)?
   - Recommended: **Both**, split cleanly as two explicit modes/entry paths in `SKILL.md` (`Setup / Audit` vs `Cut / Verify Release`) so cutting a release never skips pre-flight checks and setting up infra never accidentally triggers a live publish.
3. **CI Platform Default:**
   - Default to **GitHub Actions** (OIDC Trusted Publishing, Immutable Releases, Artifact Attestations, Environments) while keeping core invariants (version SSOT, split build/publish, draft-then-publish, digest promotion) platform-agnostic so GitLab CI / Buildkite repos still work cleanly.
4. **Install / Authoring Location:**
   - Place skills under `skills/` (e.g., `skills/program-release/SKILL.md` + `references/*.md`), compatible with `npx skills add` and manual copy into `.agents/skills/` or `~/.agents/skills/`.
5. **Interactive Human-Only Steps:**
   - Certain release prerequisites cannot be automated by an agent (creating Apple Developer ID certs, registering Azure Artifact Signing profile, configuring npm/crates.io/PyPI Trusted Publishers in web UI, creating Homebrew tap repo PAT/GitHub App). The skill should output a crisp, exact **Human Setup Checklist** (or hand off to the `wizard` skill) for those one-time portal steps while automating every file/workflow in the repo.
