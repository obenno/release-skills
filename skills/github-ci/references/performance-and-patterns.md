# GitHub Actions Performance, Caching, Artifacts & Runtime Patterns

Reference for triggers, concurrency, ecosystem caching, build-once architectures, artifact reliability, reusable workflows, and live CI runtime gotchas.

---

## 1. Triggers, Concurrency & Matrix Hygiene

- **Always include `workflow_dispatch`** on CI, docs, and release workflows (with `dry_run: true` default on any publishing workflow) for manual rehearsal without dummy commits.
- **Include `pull_request` on new PR-validation workflows:** A workflow defining only `workflow_dispatch`/`workflow_call` will never validate the PR introducing it.
- **Remember rerun SHA semantics:** Clicking "Re-run jobs" tests the **original commit SHA**, not newly pushed commits.
- **Match concurrency to mutation risk:**
  - PR/branch CI: `group: ci-${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: true` (cancels superseded pushes).
  - Production releases/deploys: constant global group (e.g., `group: package-release`), **`cancel-in-progress: false`** so concurrent tags serialize; scope dry runs per-ref (`dry-run-${{ github.ref }}`).
- **Job & matrix guardrails:**
  - Set `timeout-minutes` on every job (e.g., `15`–`30`) to cap hung builds.
  - Use `fail-fast: false` on OS/arch matrices so one platform failure never hides diagnostics on other platforms.
  - Balance runner version pinning against pool availability: pin exact OS runners when ABI/glibc floors matter, but check current GitHub runner deprecations and pool capacity—even rolling `macos-latest` arm64 pools can periodically hit 15-minute runner-acquisition timeouts under capacity constraints (keep matrix build jobs decoupled from downstream `stage`/`publish` jobs with multi-day artifact `retention-days` so `gh run rerun <id> --failed` reuses passing Linux/Windows artifacts, and set `MACOSX_DEPLOYMENT_TARGET` on rolling macOS images to preserve older macOS compatibility).
  - Set `defaults: { run: { shell: bash } }` on cross-OS jobs; keep Node/Python helper scripts OS-aware (`path.relative` + `path.sep` instead of `startsWith(root + '/')`), and consider committing `.gitattributes` (`* text=auto eol=lf`) whenever adding Windows runners (`core.autocrlf=true`).

---

## 2. Ecosystem Caching & Toolchain Best Practices

Always use frozen lockfile installs (`cargo ... --locked`, `npm ci --prefer-offline --no-audit`, `pnpm install --frozen-lockfile`, `uv sync --frozen`).

| Ecosystem | Recommended Setup & Caching Pattern | Key Gotchas |
| :--- | :--- | :--- |
| **Rust** | `Swatinem/rust-cache` (default); add `mozilla-actions/sccache-action` (`SCCACHE_GHA_ENABLED: "true"`) + fast linker (`lld`) for large workspaces. | On non-cached cross-OS matrices, install with `rustup toolchain install <ver> --profile minimal` to skip docs/clippy/rustfmt. Never treat caches as release outputs—compile release archives into a fresh `--target-dir`. |
| **Node / npm / pnpm** | `actions/setup-node` with `cache: 'npm'`/`'pnpm'` + `cache-dependency-path`. | Set `package-manager-cache: false` when a job runs Node scripts with zero `npm install` (avoids noisy misses). On small repos, benchmark `pnpm-store` caching vs direct download; avoid PR cache thrash (PRs read default-branch cache but write only to their own isolated branch scope, competing for the 10 GB repo cap). |
| **Python (`uv`)** | `astral-sh/setup-uv` with `enable-cache: true` bound to `uv.lock` / `pyproject.toml`. | Provide clean `restore-keys` prefixes so PRs inherit base-branch cache cleanly without duplicating `.venv` layers. |
| **Go** | `actions/setup-go` with `cache: true` (`cache-dependency-path: '**/go.sum'`). | Covers both `~/go/pkg/mod` and `~/.cache/go-build`. |
| **Pixi / Conda** | `prefix-dev/setup-pixi` with explicit `environments:` and `cache: true` (or `false` for strict isolation). | `pixi-version` requires a leading **`v`** (`'v0.77.1'`, not `'0.77.1'`). Do not force Linux-only Pixi envs onto macOS/Windows matrix runners. |

- **Cache warming for `workflow_call` workflows:** Trigger a lightweight build-only run on `push` to the integration branch (`dev`) so its lockfile cache stays warm for PRs and release tags.
- **Host-runner portability:** Never depend on workstation paths (e.g., `/data/tmp/...`) or host-pinned ELF/sandbox harnesses (`bwrap`/`strace`/local `ldd`) inside hosted CI; use `$RUNNER_TEMP` / `os.tmpdir()` and separate host-pinned qualification suites from hosted CI.

---

## 3. Build-Once Architecture, Composite Actions & Reusable Workflows

- **Build once, smoke everywhere:** Avoid compiling Rust/C++/WASM twice in parallel Ubuntu jobs or repeating builds on macOS/Windows when validating a platform-independent artifact (JS/WASM/pure Python). Build and pack once on Linux, upload the artifact with its SHA-256, and run slim runtime-only consumer smoke jobs (`setup-node`, `setup-bun`, etc.) on secondary OSes only when cross-OS coverage is needed.
- **Composite Actions vs Reusable Workflows:**
  - **Composite Actions (`.github/actions/<name>/action.yml`):** Encapsulate repeated setup + toolchain + cache steps within a repo (single place to update versions/SHAs).
  - **Reusable Workflows (`on: workflow_call`):** Share whole multi-job validation or build pipelines (e.g., build-only `docs.yml` called by `release.yml` before publishing so broken docs halt release early).

---

## 4. Artifact Passing Hygiene & Runtime Pitfalls

### 4.1 Upload & Verification Hygiene
- Pass exact artifact SHA-256 digests across jobs via job `outputs` (or pinned `env:`) and verify `sha256sum -c` immediately after `download-artifact`.
- Always set `if-no-files-found: error`, explicit file globs (never whole scratch directories), right-sized `retention-days` (short e.g. `1` for CI; longer for staged release bundles if human Environment approval or publish retries may span several days), and `${{ github.sha }}-${{ github.run_attempt }}` in artifact names (prevents retry collisions).
- Pass **`compression-level: 0`** when uploading already-compressed archives (`.tar.gz`, `.tgz`, `.zip`).

### 4.2 Real-World Runtime Gotchas & Mitigations
1. **Artifact upload → immediate download race:** Calling `actions/download-artifact` by `artifact-ids` immediately after `actions/upload-artifact` in the same job can intermittently fail with `Found 0 artifact(s)` due to API indexing lag. Prefer verifying in a downstream `needs:` job, or wrap immediate by-ID downloads in a short bounded retry/backoff loop.
2. **Cross-OS gzip byte variance:** Gzip compression bytes can differ across OSes and zlib versions. When stripping/restoring or verifying tarballs across OS runners, bind the **uncompressed USTAR tar stream SHA-256** and operate strictly on parsed USTAR member ranges (never raw `Buffer.indexOf`).
3. **Bare `npm publish dir/file.tgz` parsed as GitHub shorthand:** Always prefix local tarballs with `./` (`./release-artifact/pkg.tgz`) or an absolute path—otherwise npm parses `dir/file.tgz` as `owner/repo` and runs `git ls-remote ssh://git@github.com/...`. Share the exact `TARBALL` path output between smoke and publish jobs and rehearse `npm publish "$TARBALL" --dry-run --offline --ignore-scripts --access public` in CI smoke.
4. **Registry async processing & multi-stage CDN propagation lag after publish:** Publish processing and CDN propagation on registries like npm (`Your package is being processed and may take a few minutes to become available`) routinely take 3+ minutes per stage rather than tens of seconds—short 2-minute poll loops frequently time out across multi-stage monorepo topological chains or platform-package → launcher publishes. Consider polling sub-packages concurrently against a generous per-stage deadline (e.g., ~10 minutes) with a matching job `timeout-minutes` (e.g., `35`), keeping publish steps idempotent (skipping versions already visible), and splitting `publish`, `github-release`, and `deploy-docs` into separate jobs so "Re-run failed jobs" recovers safely without re-running irreversible publishes.
5. **Version-bump, new-package & prerelease-only registry checks:** Compare against live registry metadata (`--prefer-online`), never against `HEAD^` (which may already hold the bumped version on release commits) and never with unanchored substring `grep` (where `1.2.3` matches `1.2.30`). Note that bare `npm view <pkg>` resolves `latest` and can return empty stdout for prerelease-only packages; consider exact `<pkg>@<ver>` or range selectors (`<pkg>@>=0.0.0`), and ensure monotonicity guards explicitly allow brand-new packages (`404`) and prerelease-only bootstrap stubs (e.g., `0.0.1-init.0`) rather than requiring a pre-existing stable baseline.
6. **Checkout-less `gh` CLI jobs:** Jobs that skip `actions/checkout` (such as isolated artifact-only `stage` or `publish-release` jobs) have no `.git` directory, so `gh release ...` fails unless repository context is supplied explicitly (e.g., `GH_REPO: ${{ github.repository }}` or `-R`). Because dry runs often skip live release steps, consider guarding this in workflow tests.
7. **`set -o pipefail` + `grep -q` SIGPIPE (exit 141):** Piping a producer into `grep -q` under `set -euo pipefail` can fail intermittently when `grep -q` exits immediately on an early match and triggers `SIGPIPE` on the upstream command. Consider here-strings (`grep -Fxq -- "$pat" <<< "$data"`) or non-short-circuiting checks.
