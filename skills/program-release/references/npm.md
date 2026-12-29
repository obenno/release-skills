# npm Package Release Reference

Applies to pure JS/TS libraries, ESM/dual packages, CLI-via-npm tools, WASM-backed npm packages, and native N-API / prebuilt-binary wrapper packages.

---

## 1. `package.json` Release Contract

- **Module format:** Default to `"type": "module"` (ESM-first). Add CJS dual output only when CommonJS consumers explicitly require it.
- **Strict `"exports"` map:** Put **`"types"` first** in every conditional export object:
  ```json
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  }
  ```
- **Explicit `"files"` allowlist:** List only shipped build artifacts and legal/user docs (`["dist", "README.md", "LICENSE", "NOTICE"]`). Exclude tests, fixtures, CI configs, `website/`, and `.env` files.
- **Provenance & Registry Metadata:** Set `"repository"` (exact GitHub repo URL required for npm provenance verification), `"homepage"` (prefer the live documentation site over a bare repository `#readme` anchor when available), `"bugs"`, `"keywords"`, `"license"`, `"engines"`, and `"sideEffects"`. For public scoped packages (`@org/pkg`), declare `"publishConfig": { "access": "public" }` in every manifest (scoped packages default to private on npm).
- **Shipped README & Tarball Immutability:** `npmjs.com` renders `README.md`, `homepage`, `keywords`, and `bugs` exclusively from the published tarball—fixing broken docs or links on npm requires cutting a new patch release. Before tagging, audit every shipped per-package `README.md` for:
  - **Broken relative links:** Relative paths (`../../docs/...`, `LICENSE`, `tests/README.md`) 404 on `npmjs.com`—use absolute `https://` URLs (pointing to the docs site, release tags, or default branch rather than `blob/dev/`).
  - **Stale internal or pre-release prose:** Remove development-phase wording (`"Target version: ..."`, `"After publication, install with..."`, internal milestone gates) and obsolete version qualifiers on newly scoped packages.
  - **Renderer compatibility:** Avoid relying on raw `mermaid` code fences in npm-rendered READMEs where registries may not render diagrams cleanly.

---

## 2. Mandatory 4-Step Pre-Publish Validation Gate

Run all four checks in CI (build job, zero publish credentials) before publishing:

1. **Tarball Inventory & Size Guard:** Run `npm pack --dry-run --json` and assert the file list matches expected build outputs (no leaked sources/tests/docs sites) and stays within size budget.
2. **Export Integrity (`publint`):** Run `npx --yes publint --strict` against the packed package to validate `exports`, `main`, `module`, `types`, and `bin`.
3. **TypeScript Resolution (`attw`):** Run `npx --yes @arethetypeswrong/cli --pack` to verify `.d.ts` resolution across `node10`, `node16` (ESM/CJS), and `bundler`.
4. **Clean-Room Smoke Install, Publish Rehearsal & Exact-Artifact Handoff:** Pack `.tgz` once with `npm pack`, record its SHA-256, and install that exact tarball into an isolated `/tmp` directory outside the workspace (zero workspace hoisting) verifying ESM `import`, CJS `require` (if dual), `tsc --noEmit`, and CLI `--version` (if `"bin"` is declared). Always prefix local tarball paths with `./` (never bare `dir/pkg.tgz`, which npm parses as GitHub shorthand `git ls-remote`) and rehearse `npm publish "$TARBALL" --dry-run --offline --ignore-scripts --access public` using the exact shared `TARBALL` output in CI smoke. Run on Linux by default; add macOS/Windows smoke legs when cross-platform smoke coverage is chosen or the package touches CLI/FS/process/native `optionalDependencies` (see [`references/cross-platform.md`](cross-platform.md)). Publish the exact verified `.tgz` bytes—never repack from checkout in the publish job.

---

## 3. Native Binary & N-API Wrapper Packages (`optionalDependencies`)

For packages shipping compiled Rust/Go/C++ binaries or `napi-rs` addons:
- **Zero `postinstall` downloads:** Never fetch binaries in a `postinstall` script (breaks offline/corporate environments and flags supply-chain scanners).
- **Platform Sub-Packages:** Publish one tiny package per platform (`@scope/pkg-darwin-arm64`, `@scope/pkg-darwin-x64`, `@scope/pkg-linux-x64-gnu`, `@scope/pkg-linux-x64-musl`, `@scope/pkg-win32-x64-msvc`) with exact **`"os"`**, **`"cpu"`**, and **`"libc"`** (`"glibc"` or `"musl"` on Linux) fields in `package.json`.
- **Root Meta-Package:** Reference every platform package at the exact pinned release version under `"optionalDependencies"`.
- **Publish Order Invariant:** Publish all platform sub-packages **first**, confirm registry visibility, then publish the root meta-package.
- **npm 11.x Lockfile Guard:** Some cross-OS npm lockfile flows can omit `optionalDependencies`. In the JS loader, consider throwing an actionable error naming the missing platform package and clean reinstall workaround (`rm -rf node_modules package-lock.json && npm install`), and smoke-test clean installs across confirmed target OSes in CI.
- **Thin launcher pitfalls to guard:**
  - **Self-recursion & sibling lookup:** If the launcher falls back to searching `PATH` for a native binary, compare canonical paths (`realpathSync`) so it cannot re-invoke its own `.bin` shim in a loop. In native CLIs that locate sibling binaries beside the executable, consider checking `canonicalize(exe).parent()` before `exe.parent()` so symlinks resolve to the bundle's own sibling tools.
  - **Windows case-insensitive env:** Copying `process.env` into a plain object (`{ ...process.env }`) loses Windows case-insensitivity (`Path` vs `PATH`), so consider case-insensitive env lookups on `win32`.

---

## 4. Publishing via OIDC Trusted Publishing & Channel Discipline

### 4.1 OIDC Trusted Publishing (Zero `NPM_TOKEN`)
- **Trust setup (one-time per-package human step):** Bind each package to GitHub Actions (owner, repo, **exact workflow filename**, optional GitHub Environment e.g. `npm-publish`) via either the modern npm CLI (verify current `npm trust --help` flags—for example, `npm trust github <pkg> --file release.yml --repo <owner>/<repo> --env npm-publish --allow-publish -y`, plus `gitlab`/`circleci`/`list`/`revoke`) or `npmjs.com` → Package Settings → Trusted Publishers. The CLI path avoids manual click-through errors when bootstrapping multi-package or platform-matrix releases.
  - *First-publish bootstrap options:* Check whether npm supports pending Trusted Publishers (or org-level policies) at release time; if each package still must exist before attaching a Trusted Publisher, present the trade-offs to the user rather than defaulting to CI secrets:
    1. **Zero-CI-secret placeholder stub + OIDC:** Publish minimal stubs locally (`0.0.0`, or a standard numeric prerelease such as `0.0.1-init.0 --tag init`—note that npm can reject certain reserved prerelease strings like `0.0.0-stage` with `E403 Forbidden`), bind Trusted Publishers (via `npm trust` or web UI), and let CI publish the real release with OIDC + Sigstore `--provenance`. Once the real stable release claims `latest`, deprecating the `0.0.0` placeholder is optional/cosmetic.
    2. **Direct local publish of exact verified tarballs:** Publish the SHA-256-verified release tarballs once locally in dependency order (`npm publish ./pkg.tgz --access public --tag latest --ignore-scripts`), confirm live SHA-256 parity against `SHA256SUMS`, then bind Trusted Publishers for subsequent releases (avoids a stub version in npm history, though the initial version will lack CI Sigstore provenance).
    3. **Temporary scoped bootstrap token:** Set a short-lived granular org/package token (with 2FA bypass) on the protected CI publish environment, run the release workflow, then bind Trusted Publishers and delete the secret.
  - *Headless / SSH & interactive 2FA hygiene:* Pasting `npm login` together with a multi-package `npm publish` loop into a terminal often hangs because npm reads stdin for `Press ENTER to open in the browser...` (consuming pasted lines) and invokes `xdg-open`. Prefer an **idempotent script file** (skipping packages that already exist so partial runs resume cleanly), set `npm_config_browser=false` so auth URLs print immediately without hanging `xdg-open`, or pass `--otp=<code>` for TOTP; npm's browser web-auth flow may also offer a short temporary 2FA-skip window for sequential multi-package operations. Repeat bootstrap planning whenever adding a **new platform sub-package** or migrating to a **new org scope**.
- **Workflow requirements:**
  - GitHub-hosted runner with a Node/npm version supporting OIDC Trusted Publishing (verify current minimum supported versions).
  - Job permissions: `contents: read`, `id-token: write`.
  - Explicitly `unset NODE_AUTH_TOKEN` (and `NPM_TOKEN`) when publishing via OIDC (an ambient token can cause npm to skip OIDC).
  - Pass `--provenance` **only** when `github.event.repository.private == false` (npm provenance fails on private repos; public repos using OIDC emit Sigstore provenance).
  - **Token fallback hygiene:** If falling back to a temporary token (e.g., first-ever publish bootstrap), write a `0600` temp `.npmrc` inside `$RUNNER_TEMP` and pass `--userconfig "$RUNNER_TEMP/publish.npmrc"` instead of mutating `~/.npmrc`.

### 4.2 Explicit `--tag` Channel Enforcement
`npm publish` **defaults to `latest`** even when `package.json` version is `1.2.3-beta.1`. Always pass `--tag "$NPM_TAG"` explicitly:
```bash
npm publish --access public --tag "${NPM_TAG}"
```
- `1.2.3` on `main` → `--tag latest`
- `1.2.3-rc.1` → `--tag next` (or `rc`)
- `1.2.3-beta.1` → `--tag beta`
- `1.2.3-canary.20261220.1` → `--tag canary`
- `1.x` maintenance release while `2.x` is current → `--tag v1-lts`

### 4.3 Monorepos, Scope Migrations & Secondary Registries
- **Monorepos:** Use **Changesets** (`changesets/action`) or `pnpm publish -r --access public --tag "$NPM_TAG" --no-git-checks` in topological dependency order (e.g., core → adapters → CLI/integrations), waiting for each layer's registry visibility before publishing dependents.
- **Migrating packages to a new org scope (e.g., unscoped or `@old/*` → `@org/*`):**
  - **Scoped tarball filenames:** `npm pack` strips `@` and replaces `/` with `-` (`@scope/pkg@1.2.3` → `scope-pkg-1.2.3.tgz`). Derive tarball names through a shared helper across packaging scripts, CI globs, `SHA256SUMS`, smoke-test paths (`node_modules/@scope/pkg/...`), and workflow tests.
  - **Separate active code from frozen records & orthogonal versions:** Update active manifests, imports, launchers, CI, and live docs while keeping immutable historical release notes, ADRs, sealed qualification inventories, and orthogonal schema/protocol versions untouched.
  - **Fresh package bootstrap:** Every package under the new scope is brand-new to npm—declare `"publishConfig": { "access": "public" }` on each manifest and complete first-publish bootstrap + per-package Trusted Publisher binding (no org-wide wildcard Trusted Publishers).
  - **Deprecate old packages after live verification (never unpublish):** Only after all new scoped packages verify live on npm, run `npm deprecate <old-pkg> "Moved to @org/<new-pkg>"` (omitting `@version` deprecates all published versions) so existing consumer lockfiles continue resolving cleanly.
- **Optional Registries:** **JSR** (`npx jsr publish` with OIDC) for TS-native Deno/Bun/Node consumers, or **GitHub Packages** (`npm.pkg.github.com`) for private org packages.

---

## 5. npm Verification Checklist & Registry Query Pitfalls

- **Pre-publish:** All 4 pre-publish gates pass (`npm pack` inventory, `publint --strict`, `attw --pack`, clean-room install test); every shipped per-package `README.md` has absolute URLs and current metadata; `NPM_TAG` matches channel rules; platform sub-packages or renamed scoped packages are built, smoke-tested, and bootstrapped for Trusted Publishing.
- **Prerelease-only & initial-publish query pitfalls:**
  - Bare `npm view <pkg> versions --json` implicitly resolves `@latest` and can exit `0` with empty stdout when a package only has prerelease tags (e.g., `next`/`beta`/`init`) and no `latest` tag. Consider querying exact `<pkg>@<version>` for duplicate, retry-skip, visibility, and dist-tag checks, and a range selector (such as `<pkg>@>=0.0.0`) for stable monotonicity checks.
  - Monotonicity guards that assert "at least one stable version already exists on npm" will fail closed on brand-new packages (HTTP `404`) and on packages holding only a prerelease bootstrap stub (e.g., `0.0.1-init.0`). Explicitly allow initial `404` and prerelease-only baselines while continuing to reject malformed metadata, integrity conflicts, and stable-version regressions.
- **Post-publish, multi-stage propagation & live verification:** npm publish processing (`Your package is being processed and may take a few minutes to become available`) and CDN propagation routinely exceed short 2-minute poll caps—especially across multi-stage monorepo dependency chains or platform-package → launcher releases. Consider polling sub-packages **concurrently** against a generous per-stage budget (e.g., ~10 minutes) with a matching job `timeout-minutes`, and keep publish steps idempotent (skipping versions already visible on npm) so retrying a failed job recovers cleanly. Confirm `npm view <pkg>@<ver> dist-tags` did not overwrite `latest` on a prerelease, verify `npm audit signatures` provenance (public repos), verify live README parity via the registry API (note: bare automated HTTP fetches against `www.npmjs.com/package/...` HTML pages can return `403` due to bot protection even when the package is live—query `registry.npmjs.org` / `npm view` instead), and confirm clean `npm install <pkg>@<ver>` succeeds.
