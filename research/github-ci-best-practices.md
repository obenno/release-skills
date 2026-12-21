# GitHub Actions CI Workflow — 2026 Best Practices Exploration

Research foundation for the `github-ci` sub-skill, combining current GitHub Actions security/architecture standards with real-world multi-OS, monorepo, and release-adjacent CI failure patterns.

---

## 1. Core CI Architecture Principles

1. **Right-Size to the Codebase (Never Over-Engineer by Default):**
   - Investigate languages, lockfiles, test duration, repo visibility, branching policy (`dev` → `main` default), and deployment coupling before proposing workflows.
   - Classify CI tier explicitly and confirm with the user:
     - **Lean / Solo:** Single `ci.yml` (`lint` + `test` + `build` on `ubuntu-24.04`), concurrency cancellation, lockfile caching, `actionlint`.
     - **Standard Team:** Split fast lint/typecheck vs heavier test/build jobs, path-aware filtering behind a **deadlock-free required gate job**, `actionlint` + `shellcheck` + `zizmor`, SHA-pinned actions, GitHub Rulesets.
     - **Hardened / Multi-Target:** Build-once + slim cross-OS consumer smoke, explicit `paths` native dry-run matrix, reusable `workflow_call` builds (e.g., docs/packages), executable workflow unit tests, merge queue (`merge_group`), and strict artifact SHA-256 verification.
2. **Build Once, Smoke Everywhere:**
   - Never repeat heavy Rust/C++/WASM builds across parallel jobs on the same OS or across OS runners when validating a platform-independent package. Compile and pack once on Linux, upload the artifact with SHA-256, and run slim runtime-only smoke jobs on macOS/Windows only when cross-OS behavior matters.
3. **Separate Portable CI from Host-Pinned Qualification:**
   - GitHub-hosted runners never carry workstation-specific paths (e.g., `/data/tmp/...`) or local ELF/sandbox hashes (`bwrap`, `strace`, host `ldd`). Scripts must use `$RUNNER_TEMP` / `os.tmpdir()` and keep host-pinned qualification outside generic hosted CI.

---

## 2. Triggers, Path Filters, Rulesets & The Required-Check Deadlock

### 2.1 The `paths-ignore` + Required Status Checks Deadlock
- When a workflow uses workflow-level `on.pull_request.paths` or `paths-ignore` and a PR touches only ignored files (e.g., `README.md` or `docs/`), **GitHub never starts the workflow and creates zero check runs**.
- If any job in that workflow is listed as a **Required Status Check** in branch protection or GitHub Rulesets, the PR stays permanently stuck in **`Expected — Waiting for status to be reported`**.

### 2.2 Modern Solutions (2025–2026 Standard)
- **Pattern A — Always-Run Aggregator Gate Job (Recommended when Rulesets require CI):**
  - Remove workflow-level `paths`/`paths-ignore` from the required CI workflow.
  - Detect changed paths inside a fast `changes` job (e.g., `dorny/paths-filter` or `git diff`) and conditionally skip heavy jobs via job-level `if:` (`needs.changes.outputs.code == 'true'`).
  - Add a final lightweight **`ci-gate`** job (`if: always()`, `needs: [lint, test, ...]`) that inspects `needs.<job>.result`: fails if any required upstream job is `failure` or `cancelled`, and succeeds if every upstream job is `success` or `skipped`.
  - Register **only `ci-gate`** as the Required Status Check in GitHub Rulesets — adding/renaming test jobs never breaks Rulesets, and docs-only PRs pass cleanly in seconds.
- **Pattern B — Non-Required Specialized Workflows:**
  - Keep expensive optional or domain-specific workflows (e.g., `docs.yml`, `native-dry-run.yml`) outside mandatory Rulesets (or behind their own path-aware gate) and audit **every indirect input** in their `paths:` list (`.gitattributes`, lockfiles, `LICENSE*`, `NOTICE`, manifests, shared scripts, and the workflow YAML itself).
- **Merge Queue (`merge_group`) Compatibility:**
  - If GitHub Rulesets enable **Require merge queue**, every workflow providing a required check MUST include `merge_group:` alongside `pull_request:` (and avoid workflow-level `paths-ignore` that would starve the queue branch `gh-readonly-queue/...`).
- **Always include `workflow_dispatch`:** Enables manual rehearsal/re-verification on any branch without dummy commits (default `dry_run: true` on any workflow capable of publishing or deploying).

---

## 3. Concurrency, Runners, Toolchains & Caching

- **Concurrency Rules:**
  - PR / branch CI: `group: ci-${{ github.workflow }}-${{ github.ref }}` with `cancel-in-progress: true` (stops burning minutes on superseded pushes).
  - Production releases / deployments / Pages: constant global group (e.g., `group: package-release`) with **`cancel-in-progress: false`** so concurrent tags never race; isolate dry runs into per-ref groups (`dry-run-${{ github.ref }}`).
- **Runner & Matrix Hygiene:**
  - Pin explicit runner versions (`ubuntu-24.04`, `ubuntu-24.04-arm`, `macos-15`, `windows-2025`) when ABI/SDK reproducibility matters.
  - Set `timeout-minutes` on every job (e.g., `15`–`30`) so stalled commands never burn 6 hours of runner quota.
  - Use `fail-fast: false` on OS/architecture matrices so one platform failure doesn't cancel diagnostics on the other platforms.
  - Always use frozen lockfile installs (`cargo ... --locked`, `npm ci --prefer-offline --no-audit`, `pnpm install --frozen-lockfile`, `uv sync --frozen`).
- **2025–2026 Ecosystem Caching Best Practices:**
  - **Rust:** `Swatinem/rust-cache` (90% default); add `mozilla-actions/sccache-action` (`SCCACHE_GHA_ENABLED: "true"`) + fast linker (`lld`) for large workspaces. On non-cached cross-OS matrices, `rustup toolchain install <ver> --profile minimal` avoids downloading unneeded docs/components.
  - **Node / pnpm / npm:** `actions/setup-node` with `cache: 'npm'`/`'pnpm'` + `cache-dependency-path`. Explicitly set `package-manager-cache: false` when a job only runs Node scripts without installing dependencies. Benchmark `pnpm-store` caching on small repos and consider skipping PR cache writes (`save-cache: false` where supported) to prevent 10 GB repo cache thrashing (remember: PRs read default-branch caches but write only to their own isolated branch scope).
  - **Python (`uv`):** `astral-sh/setup-uv` with `enable-cache: true` bound to `uv.lock` / `pyproject.toml`.
  - **Go:** `actions/setup-go` with `cache: true`.
  - **Pixi / Conda:** Pass `v`-prefixed versions (`pixi-version: 'v0.77.1'`, not `'0.77.1'`), specify `environments:` explicitly, and avoid forcing Linux-only Pixi configs onto macOS/Windows matrix runners.
  - **Cache warming for `workflow_call` workflows:** Trigger a lightweight build-only run on `push` to the integration branch (`dev`) so its lockfile cache stays warm for PRs and release tags.
- **Composite Actions vs Reusable Workflows:**
  - **Composite Actions (`.github/actions/<name>/action.yml`):** Deduplicate repeated setup + toolchain + caching steps inside a repo (one place to bump versions/caches).
  - **Reusable Workflows (`on: workflow_call`):** Share whole multi-job build/validation pipelines across workflows or org repos (e.g., a build-only `docs.yml` called by `release.yml`). Never grant deploy permissions inside a reusable build workflow.

---

## 4. Security Hardening & Static Analysis (2025–2026 Standard)

Supply-chain compromises of third-party actions (e.g., `tj-actions`) and fork PR "pwn requests" make workflow hardening mandatory:

1. **Least-Privilege Permissions:** Set top-level `permissions: {}` (or `permissions: { contents: read }`) and grant elevated scopes (`id-token: write`, `contents: write`, `pages: write`, `attestations: write`, `actions: read`) strictly per job.
2. **Full 40-Char SHA Pinning + Enforcement:** Pin every third-party `uses:` to a 40-char commit SHA with a trailing version comment (`uses: actions/checkout@<sha> # v4.2.2`), pin container images to `@sha256:<digest>`, and enable GitHub's native **SHA Pinning Enforcement** policy + Dependabot/Renovate `github-actions` updates.
3. **Checkout Token Hygiene:** Set `persist-credentials: false` on `actions/checkout` in every job that does not push commits/tags; pass `ref: ${{ github.sha }}` in reusable/matrix checkouts.
4. **Fork PR Safety (`pull_request` vs `pull_request_target`):**
   - Default to `pull_request` (runs untrusted fork code with read-only token and zero secrets).
   - Never check out, build, or execute PR branch code under `pull_request_target` (pwn-request vulnerability). Reserve `pull_request_target` strictly for non-code-execution triage using only base-branch logic.
5. **Template / Script Injection Defense:** Never interpolate untrusted `${{ github.event.* }}` or dynamic expressions directly inside `run:`. Map every expression to an `env:` variable and quote `"$VAR"` in bash.
6. **Secret & Log Hygiene:** Never write raw secrets to disk (write `${NODE_AUTH_TOKEN}` placeholder into `0600` `$RUNNER_TEMP/.npmrc` and pass the secret via step env); keep restricted/sensitive test fixtures out of Actions artifacts and summarize failure diagnostics instead of dumping raw fixture payloads.
7. **Three-Tool Static Analysis Triad + Executable Workflow Tests:**
   - **`actionlint` WITH `shellcheck` on `PATH`:** Running `actionlint` without `shellcheck` silently skips shell quoting/expansion checks inside `run:` blocks! (Watch out for JS backtick `${x}` inside single-quoted `node -e '...'` triggering SC2016; move complex scripts to `scripts/*.mjs`.)
   - **`zizmor`:** Security static analyzer catching template injection, excessive permissions, unpinned actions, unsafe `pull_request_target`, and artifact/cache poisoning (run locally and in CI).
   - **Executable workflow unit tests (for critical release/security guards):** Parse `.github/workflows/*.yml` in the repo test suite to assert structural invariants (`needs:` graph, absence of deploy permissions in build workflows) and **execute** extracted inline bash/Node guards against mocked tools and adversarial inputs (e.g., wrong-case `refs/tags/V1.2.0` catching GitHub Actions' case-insensitive `==`).

---

## 5. Artifact Transfer, Retries & Real-World Runtime Gotchas

- **Artifact upload hygiene:** Always set `if-no-files-found: error`, `compression-level: 0` on pre-compressed `.tar.gz`/`.tgz`/`.zip`, explicit file globs (never whole scratch dirs), minimal `retention-days` (`1` CI / `7` release), and `${{ github.sha }}-${{ github.run_attempt }}` in artifact names to prevent retry collisions.
- **Upload→Download eventual consistency race:** Calling `actions/download-artifact` by `artifact-ids` immediately after `actions/upload-artifact` in the same job can intermittently return `Found 0 artifact(s)`; prefer downstream `needs:` jobs or a bounded retry/backoff wrapper.
- **Rehearse exact publish commands offline:** Pass `./dir/file.tgz` (never bare `dir/file.tgz`, which npm interprets as GitHub shorthand `git ls-remote`) and run `npm publish "$TARBALL" --dry-run --offline --ignore-scripts` in CI smoke.
- **Registry CDN propagation lag:** Immediately after `npm publish`, `npm view <pkg> version --prefer-online` in the next job can still return the previous version; poll with bounded backoff and keep `publish`, `github-release`, and `deploy-docs` in separate jobs so "Re-run failed jobs" never re-runs an irreversible publish.
- **GitHub Environments & tag deployment policies:** Default `github-pages` and deployment environments allow branches only (`main`/`dev`); explicitly add `v*.*.*` tag rules when deploying from release tags, and keep dry runs outside protected production environments.
- **Actions `==` is case-insensitive:** Always perform case-sensitive ref/tag comparisons in bash/Node (`[ "$GITHUB_REF" = "refs/tags/v${VERSION}" ]`), never solely in Actions `if:` expressions.
