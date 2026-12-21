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
  - Pin exact runner versions (`ubuntu-24.04`, `ubuntu-24.04-arm`, `macos-15`, `windows-2025`) when ABI/SDK versions matter.
  - Set `defaults: { run: { shell: bash } }` on cross-OS jobs; keep Node/Python helper scripts OS-aware (`path.relative` + `path.sep` instead of `startsWith(root + '/')`).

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
- Always set `if-no-files-found: error`, explicit file globs (never whole scratch directories), minimal `retention-days` (`1` CI / `7` release), and `${{ github.sha }}-${{ github.run_attempt }}` in artifact names (prevents retry collisions).
- Pass **`compression-level: 0`** when uploading already-compressed archives (`.tar.gz`, `.tgz`, `.zip`).

### 4.2 Real-World Runtime Gotchas & Mitigations
1. **Artifact upload → immediate download race:** Calling `actions/download-artifact` by `artifact-ids` immediately after `actions/upload-artifact` in the same job can intermittently fail with `Found 0 artifact(s)` due to API indexing lag. Prefer verifying in a downstream `needs:` job, or wrap immediate by-ID downloads in a short bounded retry/backoff loop.
2. **Cross-OS gzip byte variance:** Gzip compression bytes can differ across OSes and zlib versions. When stripping/restoring or verifying tarballs across OS runners, bind the **uncompressed USTAR tar stream SHA-256** and operate strictly on parsed USTAR member ranges (never raw `Buffer.indexOf`).
3. **Bare `npm publish dir/file.tgz` parsed as GitHub shorthand:** Always prefix local tarballs with `./` (`./release-artifact/pkg.tgz`) or an absolute path—otherwise npm parses `dir/file.tgz` as `owner/repo` and runs `git ls-remote ssh://git@github.com/...`. Share the exact `TARBALL` path output between smoke and publish jobs and rehearse `npm publish "$TARBALL" --dry-run --offline --ignore-scripts --access public` in CI smoke.
4. **Registry CDN propagation lag after publish:** Immediately after `npm publish` succeeds, `npm view <pkg> version --prefer-online` in the next job can still return the previous version for 10–60 seconds. Poll with bounded backoff (e.g., 5–10s intervals up to 2 min) AND split `publish`, `github-release`, and `deploy-docs` into separate jobs so "Re-run failed jobs" never re-runs an irreversible publish.
5. **Version-bump checks vs parent commit:** Compare against all published stable versions from the live registry (`--prefer-online`), never against `HEAD^` (which may already hold the bumped version on release commits) and never with unanchored substring `grep` (where `1.2.3` matches `1.2.30`).
