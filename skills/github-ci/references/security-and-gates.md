# GitHub Actions Security, Gates, Rulesets & Workflow Testing

Reference for workflow hardening, deadlock-free required status checks, GitHub Rulesets/Environments, and static + executable workflow testing.

---

## 1. Supply-Chain & Workflow Hardening

1. **Top-Level Minimal Permissions:** Set `permissions: {}` (or `permissions: { contents: read }`) at workflow root; elevate (`id-token: write`, `contents: write`, `pages: write`, `attestations: write`, `actions: read`) strictly per job. Reusable `workflow_call` build workflows never hold deploy permissions.
2. **40-Char SHA Pinning + Automated Updates:**
   - Pin every third-party `uses:` to a full 40-char commit SHA with a version comment:
     ```yaml
     - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
     ```
   - **Tag-resolution trap:** When resolving the latest action tag, avoid lexicographic sorting such as unsorted `git ls-remote --tags | tail` (where `v2.9.0` sorts after `v2.35.0`). Prefer version-aware sorting (e.g., `--sort=-v:refname`) or the repository's releases API, dereference annotated tags (`^{}`) to the commit SHA, and inspect the target `action.yml` to verify its runtime and outputs.
   - Pin Docker/OCI images to `@sha256:<digest>`.
   - Add `.github/dependabot.yml` with `package-ecosystem: github-actions` so pinned SHAs stay patched, and enable GitHub's repository/org **SHA Pinning Enforcement** policy.
3. **Checkout Hygiene:** Set `persist-credentials: false` on `actions/checkout` in every job that does not push commits or tags; pass `ref: ${{ github.sha }}` inside reusable or matrix jobs for commit consistency.
4. **Fork PR Safety (`pull_request` vs `pull_request_target`):**
   - Always use `pull_request` to build and test PR code (read-only token, zero secrets).
   - Never check out, build, or execute PR head code under `pull_request_target` ("pwn request" vulnerability). Reserve `pull_request_target` solely for non-code-execution triage using base-branch logic only.
5. **Template / Script Injection Defense:** Never interpolate `${{ github.event.* }}`, inputs, or outputs directly inside `run:`. Pass every expression via step `env:` and quote `"$VAR"` in bash:
   ```yaml
   - env:
       PR_TITLE: ${{ github.event.pull_request.title }}
     run: printf '%s\n' "$PR_TITLE"
   ```
6. **Case-Sensitive Ref/Tag Comparisons:** GitHub Actions' `==` operator is **case-insensitive** (`refs/tags/V1.2.0 == refs/tags/v1.2.0` is `true`). Always enforce exact case-sensitive tag/ref checks inside a bash or Node step: `[ "$GITHUB_REF" = "refs/tags/v${VERSION}" ]`.
7. **Secret, Fixture & Log Hygiene:**
   - Never write raw secret values into files (write `//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}` into `0600` `$RUNNER_TEMP/publish.npmrc` and pass `NODE_AUTH_TOKEN` only to the publish step).
   - Keep restricted/licensed/sensitive test fixtures out of Actions artifacts (broad reader visibility + retention); redact or summarize mismatch counts instead of dumping raw fixture payloads in CI logs.

---

## 2. Deadlock-Free Required Status Checks, Rulesets & Merge Queues

### 2.1 The `paths-ignore` Deadlock Trap
If a workflow uses workflow-level `on.pull_request.paths` or `paths-ignore` and a PR modifies only ignored files (e.g., `README.md`), GitHub skips starting the workflow completely. Any job from that workflow marked as a **Required Status Check** stays permanently stuck in `Expected — Waiting for status to be reported`, blocking merges.

### 2.2 Aggregator Gate Job Pattern (Recommended for Rulesets)
1. Remove workflow-level `paths`/`paths-ignore` from the required CI workflow.
2. Run a fast `changes` job (e.g., `dorny/paths-filter` or `git diff`) outputting booleans (`code`, `docs`, `native`), and gate heavy jobs with job-level `if:` (`needs.changes.outputs.code == 'true'`).
3. Add a final lightweight **`ci-gate`** job and register **only `ci-gate`** in GitHub Rulesets:
   ```yaml
   ci-gate:
     if: always()
     needs: [lint, test, build]
     runs-on: ubuntu-24.04
     timeout-minutes: 5
     steps:
       - name: Verify required jobs succeeded or skipped cleanly
         env:
           RESULTS: ${{ toJSON(needs.*.result) }}
         run: |
           node -e '
             const results = JSON.parse(process.env.RESULTS);
             if (results.some((r) => r !== "success" && r !== "skipped")) process.exit(1);
           '
   ```
   *(Verify upstream jobs cannot all silently fail-to-run on unexpected errors: fail if any result is `failure` or `cancelled`.)*
4. **Non-required specialized workflows:** Expensive optional workflows (`docs.yml`, `native-dry-run.yml`) may use explicit `paths:` if kept outside mandatory Rulesets; audit every indirect input in `paths:` (`.gitattributes`, lockfiles, `LICENSE*`, `NOTICE`, manifests, shared scripts, and the workflow YAML itself).
5. **Merge Queue (`merge_group`):** Whenever Rulesets enable **Require merge queue**, include `merge_group:` in `on:` for every workflow supplying a required check, and ensure the gate passes cleanly on temporary queue branches (`gh-readonly-queue/...`).

---

## 3. GitHub Environments & Tag Deployment Policies

- **Isolate protected environments:** Attach `environment:` (e.g., `npm-release`, `github-pages`, `production`) **only** to publish/deploy jobs—never to `verify`/`build` jobs—so PRs and `dry_run: true` dispatches run without approval blocks or deployment secrets.
- **Explicit tag policies & avoiding skipped tag deploys:** Default `github-pages` and deployment environments allow branches only (`main`/`dev`), and a `push: branches: [main]`-only docs workflow never fires on a tag-only release. Either call docs deploy from the release workflow (`workflow_call`) or trigger on both `main` and `v*.*.*` tags, and explicitly add `v*.*.*` under **Deployment branches and tags** in the `github-pages` environment.

---

## 4. Static Analysis Triad & Executable Workflow Tests

1. **`actionlint` WITH `shellcheck` on `PATH`:**
   - Running `actionlint` without `shellcheck` skips shell analysis inside `run:` blocks. Always verify `command -v shellcheck` before running `actionlint`.
   - **Linter version drift:** Local machines and hosted runners can ship different `shellcheck` versions (for instance, a newer local version accepting `A && B || C` while an older Ubuntu runner flags `SC2015`). Prefer explicit `if ...; then ...; fi` blocks over `&& ... ||` chains, or verify against the runner's `shellcheck` version.
   - Avoid JS template literals (`` `...${x}...` ``) inside single-quoted `node -e '...'` in bash (triggers `shellcheck` SC2016); use string concatenation or extract non-trivial logic into `scripts/*.mjs`. For intentional literal `${VAR}` (e.g., `.npmrc` `printf`), add `# shellcheck disable=SC2016` with a brief reason.
2. **`zizmor` Security Audit:**
   - Run `zizmor .github/workflows` locally and optionally wire `zizmor` into CI to catch template injection, over-broad permissions, unpinned actions, unsafe `pull_request_target`, and cache/artifact poisoning.
3. **Executable Workflow Unit Tests (High-Assurance / Release Repos):**
   - In the repo's test suite, parse `.github/workflows/*.yml` to assert structural invariants (`needs:` order, absence of deploy permissions in reusable build workflows, explicit `GH_REPO` / `-R` on checkout-less `gh` steps that dry runs may skip, `./` prefix on tarball paths, pinned version/digest consistency).
   - Extract and **execute** critical inline bash/Node release guards against mocked `npm`/`gh` shell stubs and adversarial inputs (wrong-case tags `refs/tags/V1.2.0`, branch refs on non-dry dispatch, stale or prerelease-only registry responses, empty/malformed JSON, rollback attempts).
