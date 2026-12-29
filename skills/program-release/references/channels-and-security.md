# Release Channels, Versioning & Supply-Chain Security

Shared reference for `program-release`. Apply the sections that match the project's host, CI setup, and chosen trust posture (GitHub-specific sections apply only to GitHub-hosted repos using GitHub Actions). Treat specific tools, commands, and timing examples as options to evaluate against current registry and CI capabilities.

---

## 1. Versioning & Version SSOT Guard

- **SemVer 2.0.0** (`vMAJOR.MINOR.PATCH[-prerelease.N]`): default for libraries, CLIs, npm, WASM, versioned APIs, and desktop apps.
- **CalVer** (`YYYY.MM.DD` or `YYYY.MM.N`): rolling SaaS APIs or continuous-release desktop apps without SemVer API guarantees.
- **Monorepo choice:** Declare **lockstep** (one version across all packages/targets) or **independent** (per-package tags `<pkg>@X.Y.Z` via Changesets, `release-please` manifest, or `release-plz`).
- **SSOT CI Guard (runs in `prepare` before any build):**
  1. Enforce **case-sensitive** tag matching inside a `bash` step (`[ "$GITHUB_REF" = "refs/tags/v${VERSION}" ]`) — **GitHub Actions `==` is case-insensitive** (`V1.2.3 == v1.2.3` evaluates true!).
  2. Read every tracked manifest version (`package.json`, `Cargo.toml`, `tauri.conf.json`, `pyproject.toml`, `pixi.toml`, `website/package.json` if release-coupled, OpenAPI `info.version`) and abort immediately on any mismatch.
  3. **Live registry monotonicity check:** Query all published stable versions on the live registry (`--prefer-online`, never relying only on git parent commits or a mutable `latest` dist-tag) and assert a new stable release is strictly newer than every existing stable version. Explicitly allow brand-new packages (HTTP `404`) and prerelease-only bootstrap stubs (e.g., `0.0.1-init.0`) that have no prior stable baseline yet, while still rejecting malformed metadata and integrity conflicts.
  4. **SemVer discipline:** Additive public API exports (new re-exports, functions, or types) require a **minor** bump (`X.Y+1.0`), not a patch bump.

---

## 2. Branching & Release Promotion (`dev` → `main`)

Follow the repository's documented branching model; default to:
- `feature/*` → PR into **`dev`** (integration; eligible for `canary`/`nightly`/`alpha`/`beta`/`rc` prereleases).
- **`dev` → `main`** PR after stabilization/QA → **`main`** cuts `stable` (`vX.Y.Z`) releases.
- **Hotfix:** Branch from `main` (or `vX.Y.Z`), merge PR into `main`, tag `vX.Y.(Z+1)`, back-merge/cherry-pick into `dev`.
- **Branch-for-channel enforcement in CI:** Before publishing a `stable` tag (`vX.Y.Z` without `-prerelease`), verify the tagged commit is an ancestor of `origin/main` (`git merge-base --is-ancestor "$GITHUB_SHA" origin/main`).

---

## 3. Canonical Channel Routing Matrix

Derive every downstream channel deterministically from the Git tag in `prepare`:

| Channel | Git Tag Pattern | Branch | GitHub Release Flags | npm `--tag` | Desktop Updater | Package Managers | OCI / Docker Tag |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`stable`** | `vX.Y.Z` | `main` | `prerelease: false`, `make_latest: true` | `latest` | `stable/latest.json` / `latest*.yml` | Homebrew, Scoop, Winget, AUR, crates.io, PyPI | `:X.Y.Z`, `:X.Y`, `:X`, `:latest` (prod pins `@sha256:`) |
| **`vN-lts`** | `v1.Y.Z` (older major) | `release/v1` | `prerelease: false`, `make_latest: false` | `v1-lts` | Maintenance endpoint or none | Versioned formula (`@1`) only | `:1.Y.Z`, `:1.Y`, `:1` (never `:latest`) |
| **`rc`** | `vX.Y.Z-rc.N` | `dev` / `release/*` | `prerelease: true`, `make_latest: false` | `next` (or `rc`) | `rc/latest.json` or `beta` | Opt-in / none | `:X.Y.Z-rc.N`, `:rc` (staging) |
| **`beta`** | `vX.Y.Z-beta.N` | `dev` | `prerelease: true`, `make_latest: false` | `beta` | `beta/latest.json` / `beta*.yml` | Homebrew `@beta` / opt-in | `:X.Y.Z-beta.N`, `:beta` |
| **`alpha`** | `vX.Y.Z-alpha.N` | `dev` | `prerelease: true`, `make_latest: false` | `alpha` | `alpha/latest.json` | None | `:X.Y.Z-alpha.N`, `:alpha` |
| **`canary` / `nightly`** | `vX.Y.Z-canary.YYYYMMDD.N` | `dev` (schedule/push) | Rolling prerelease (avoid mutable tag if Immutable Releases enabled) | `canary` | `nightly/latest.json` | `--HEAD` / nightly only | `:nightly`, `:sha-<short>` |

**Deterministic Tag Parser (bash snippet for `prepare` job):**
```bash
TAG="${GITHUB_REF_NAME}"
VER="${TAG#v}" # for independent monorepo tags, strip "<pkg>@" or "<pkg>-v" first
if [[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  CHANNEL="stable"; IS_PRE="false"; NPM_TAG="latest"
elif [[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+-(rc|beta|alpha|canary|nightly)\.[0-9A-Za-z.-]+$ ]]; then
  PRE="${BASH_REMATCH[1]}"
  CHANNEL="$PRE"; IS_PRE="true"
  [[ "$PRE" == "rc" ]] && NPM_TAG="next" || NPM_TAG="$PRE"
else
  echo "Invalid release tag: $TAG" >&2; exit 1
fi
```
*(For maintenance branches of an older major version, override `MAKE_LATEST=false` and `NPM_TAG="v${MAJOR}-lts"`.)*

**Channel Hygiene Rules:**
- **npm:** Always pass `--tag "$NPM_TAG"`. Bare `npm publish` tags prereleases as `latest`.
- **PyPI:** Map SemVer prereleases to PEP 440 (`1.2.3-beta.1` → `1.2.3b1`, `1.2.3-rc.1` → `1.2.3rc1`).
- **Immutable Releases vs rolling `nightly`:** GitHub Immutable Releases lock tags permanently; never force-move a `nightly` Git tag in a repo with Immutable Releases enabled—use unique timestamped tags (`v0.0.0-canary.YYYYMMDD.N`) or publish nightlies to an OCI tag / S3 / R2 bucket instead.

---

## 4. Release Orchestrator Selection

Pick one orchestrator matching the repo's language and review workflow:

| Tool | Trigger / Input | Approval Gate | Best Fit |
| :--- | :--- | :--- | :--- |
| **`release-please`** | Conventional Commits | Merge Release PR | Polyglot / single-package repos (Go, Rust, Node, Python, Desktop) wanting human PR review before tagging |
| **`Changesets`** | `.changeset/*.md` files | Merge "Version Packages" PR | JS/TS monorepos & npm packages needing curated notes and workspace dependency bumps; supports `changeset pre enter <channel>` |
| **`release-plz`** | Conventional Commits + `cargo-semver-checks` | Merge Release PR | Rust workspaces (detects Rust API SemVer breaks automatically) |
| **`semantic-release`** | Conventional Commits | None (push-to-publish) | Teams wanting zero-touch continuous delivery across `main` / `beta` / `next` branches |
| **`git-cliff`** | Conventional Commits | Tag-triggered | Standalone changelog & release-notes generator paired with custom tag workflows |

---

## 5. Automated CI Hardening (When Using GitHub Actions)

*(Optional: for full GitHub Actions CI setup, Rulesets, caching, and security linting, suggest the companion `github-ci` skill. Non-GitHub CI systems—GitLab CI, Buildkite, Forgejo/Woodpecker—follow the same split-privilege and retry-safety principles.)*

1. **Deny-by-default permissions:** Put `permissions: {}` at workflow top level; grant minimal permissions per job (`contents: read` on build jobs; `id-token: write`, `contents: write`, `attestations: write`, `packages: write`, `pages: write` exclusively on publish/attest/deploy jobs).
2. **Split build, publish, release & docs jobs:**
   - Build/test jobs (including docs builds) execute untrusted scripts with **zero** publishing secrets. Building docs *before* publishing ensures a broken docs build halts the release before irreversible registry uploads.
   - Keep `publish-registry`, `github-release`, and `deploy-docs` in **separate sequential jobs** so retrying a failed GitHub Release or Pages deploy never re-attempts an irreversible `npm`/`crates.io` publish. Poll live registry metadata with generous bounded backoff (accounting for async publish processing and CDN propagation lag), make publish steps idempotent (skipping already-published versions), and guard downstream jobs so stale reruns cannot overwrite a newer `latest` release.
   - **Source-before-binary ordering (when applicable):** If registry packages bundle third-party binaries whose Corresponding Source or required companion archive lives on a GitHub Release (e.g., copyleft bundles), consider flipping the public GitHub Release live *first* and running an anonymous (auth-stripped) download + SHA-256 verification of the public source URL before publishing the binary packages—preventing partial failures from stranding public binaries without public source.
   - **Draft-release coordination for one-time local bootstrap publishes:** When a release workflow is triggered by `release: published` (e.g., to verify SHA-256 parity and run live registry smoke tests) but the first publish of a new package/scope must happen locally, keep the GitHub Release as a **draft** (with verified archives + `SHA256SUMS` attached) until the local registry publish and live SHA-256 verification succeed, then flip the release live so the workflow passes on the first attempt.
   - **Retention vs. approval windows:** When human approval gates sit between staging and downstream publish jobs, size staged artifact `retention-days` so bundles do not expire before approval or retries complete.
3. **Concurrency & dry-run separation:** Serialize production releases globally (`concurrency: { group: 'package-release', cancel-in-progress: false }`); scope dry runs per-ref (`dry_run: true` default on `workflow_dispatch`). Dry runs and PRs never publish or access signing credentials.
4. **Protected GitHub Environments & Pages tag policy:** Bind publish jobs to named environments (`release`, `npm-publish`, `crates-publish`, `pypi-publish`, `github-pages`, `production`) with deployment branch/tag rules, and verify before tagging that every publish environment allows the target release tag pattern (e.g., `v*.*.*` or the exact tag). A `push: branches: [main]`-only docs workflow never fires on a tag-only release—either invoke docs deploy via `workflow_call` from the release workflow or trigger on both `main` and `v*.*.*` tags, explicitly allowing `v*.*.*` in the `github-pages` environment policy, and version static/agent links (`?v=$VERSION`) for clean cache invalidation.
5. **Artifact & checkout-less CLI reliability:**
   - Avoid calling `actions/download-artifact` by `artifact-ids` immediately after `actions/upload-artifact` in the same job (eventual-consistency indexing lag can intermittently return `Found 0 artifact(s)`); run download verification in a downstream job (`needs:`) or add a bounded retry loop.
   - Pass `compression-level: 0` when uploading already-compressed `.tar.gz`/`.zip`/`.tgz` archives.
   - **Checkout-less CLI targeting:** Jobs that omit `actions/checkout` (such as isolated `stage` or `publish-release` jobs) have no `.git` directory, so repo-inferring CLIs like `gh release` fail unless targeted explicitly (e.g., via `GH_REPO: ${{ github.repository }}` or `-R`). Because dry-run paths often skip live release steps, consider guarding this in workflow tests.
6. **Action SHA pinning, lint & log hygiene:** Pin third-party `uses:` references to full 40-char commit SHAs with version comments (`# vX.Y.Z`, checking exact tag format like `v`-prefixed versions); set `persist-credentials: false` on non-push checkouts; lint all workflow edits with `actionlint` (with `shellcheck`); include lockfiles, `.gitattributes`, legal notices, and the workflow file itself in `paths` filters; redact/aggregate sensitive test inputs in CI failure logs.

---

## 6. OIDC Trusted Publishing (Zero Static Registry Tokens)

Prefer OIDC Trusted Publishing everywhere supported; eliminate long-lived `NPM_TOKEN`, `CARGO_REGISTRY_TOKEN`, and `PYPI_API_TOKEN` secrets:

| Registry | Portal Setup (One-Time Human Step) | Workflow Requirements | Notes |
| :--- | :--- | :--- | :--- |
| **npm** | `npm trust github <pkg> ...` CLI (check current `npm trust --help`) or `npmjs.com` → Package Settings → Trusted Publishers (owner, repo, exact workflow filename, optional environment) | Current Node/npm supporting OIDC Trusted Publishing, `permissions: { id-token: write, contents: read }`, no `NPM_TOKEN` | Automatically attaches Sigstore provenance on public repos. If packages still must exist before attaching Trusted Publishers, weigh options with the user: local minimal stub (`0.0.0` or `0.0.1-init.0 --tag init`, avoiding forbidden strings like `0.0.0-stage`) for zero CI tokens, direct local publish of verified tarballs, or a temporary scoped bootstrap token (see [`references/npm.md`](npm.md))—and remember new platform sub-packages or scope migrations. |
| **crates.io** | `crates.io` → Crate Settings → Trusted Publishing (RFC 3691: owner, repo, workflow filename, optional environment) | `permissions: { id-token: write }`, official OIDC exchange / `cargo publish` | Short-lived OIDC token replaces `CARGO_REGISTRY_TOKEN`. First-ever publish requires initial manual/token push. |
| **PyPI** | `pypi.org` → Publishing → Add pending/existing Trusted Publisher (owner, repo, workflow, environment) | `permissions: { id-token: write }`, `pypa/gh-action-pypi-publish` | Supports **pending** publishers (works even on first-ever publish!); emits PEP 740 attestations automatically. |
| **GHCR / Cloud OCI** | Repo/org package permissions or AWS/GCP/Azure OIDC IAM trust policy | `packages: write` (GHCR) or `id-token: write` (cloud OIDC) | Never store static cloud access keys or Docker PATs in secrets. |

---

## 7. Cryptographic Integrity, Attestations & Immutable Releases (Recommended for Public / High-Trust Releases)

Adopt proportionally to user risk (e.g., `SHA256SUMS` for any downloadable binary; attestations/SBOM/Immutable Releases for public production tools and regulated/enterprise software):

1. **GitHub Immutable Releases:** Enable in Repository Settings → General → Releases. Once a draft release is published, its Git tag and all attached assets are permanently locked and receive an automatic release attestation verifiable via `gh release verify <tag>` and `gh release verify-asset <tag> <file>`.
2. **Unified `SHA256SUMS`:** After all matrix builds finish, generate a single sorted `SHA256SUMS` covering every downloadable archive/installer/binary before flipping the draft release live.
3. **SLSA Build Provenance (`actions/attest-build-provenance`):**
   - Requires `permissions: { id-token: write, attestations: write, contents: read }`.
   - Provides **SLSA Build Level 2** out of the box; execute the build inside an isolated **reusable workflow** (verified with `gh attestation verify --signer-workflow ...`) for **SLSA Build Level 3**.
4. **SBOMs:** Generate SPDX or CycloneDX SBOMs (`syft`, `docker/build-push-action` `sbom: true`, or `actions/attest-sbom`) for binaries, containers, and enterprise distributions.
5. **Sigstore Cosign Keyless Signing:** Sign OCI images and optionally `SHA256SUMS` via Cosign OIDC keyless signing (`.bundle` / OCI signature attachment), verifiable with `cosign verify` / `cosign verify-blob`.

---

## 8. Rollback, Yank & Incident Containment Matrix

**Hard rule:** Never delete or force-push a published Git tag. Contain immediately, document the issue, and roll forward with `vX.Y.(Z+1)`.

| Target / Channel | Immediate Containment Action | Recovery |
| :--- | :--- | :--- |
| **GitHub Release** | Prepend `> [!WARNING]` notice to broken release notes; point `latest` to hotfix (or previous good release if not immutable-locked) | Cut `vX.Y.(Z+1)` |
| **npm** | `npm deprecate <pkg>@X.Y.Z "Broken; use X.Y.(Z-1) or X.Y.(Z+1)"` + `npm dist-tag add <pkg>@X.Y.(Z-1) latest` (avoid `unpublish` except critical security/legal within 72h) | Publish `X.Y.(Z+1)` to `latest` |
| **crates.io** | `cargo yank --version X.Y.Z` (stops new lockfiles resolving it without breaking existing `Cargo.lock`) | Publish `X.Y.(Z+1)` |
| **PyPI** | Yank version via PyPI UI/API (never delete and re-upload same version) | Publish `X.Y.(Z+1)` |
| **Desktop Auto-Updater** | Repoint channel manifest (`stable/latest.json` / `latest*.yml`) to previous known-good version (or halt rollout) | Ship patched `vX.Y.(Z+1)` |
| **API / OCI Service** | Revert GitOps / deployment manifest to previous immutable `@sha256:...` digest (safe because DB migrations are expand-and-contract) | Fix forward and promote new digest |
| **Homebrew / Scoop / Winget / AUR** | Revert formula/manifest commit or open hotfix PR pointing to previous or patched version + SHA-256 | Update to `vX.Y.(Z+1)` |
