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
- **Provenance & Registry Metadata:** Set `"repository"` (exact GitHub repo URL required for npm provenance verification), `"homepage"`, `"bugs"`, `"license"`, `"engines"`, and `"sideEffects"`.
- **Single Source of Truth for docs URLs:** `npmjs.com` reads `README.md`, `homepage`, and `bugs` exclusively from the published tarball—update them before cutting the release.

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
- **Portal setup (one-time human step):** `npmjs.com` → Package Settings → Trusted Publishers → GitHub Actions (owner, repo, **exact workflow filename**, optional GitHub Environment e.g. `npm-publish`).
  - *First-publish bootstrap options:* Check whether npm now supports pending Trusted Publishers or an API; if not, present options to the user rather than defaulting to CI secrets—for example, **(a)** publishing a local minimal placeholder (e.g., `0.0.0`) via `npm login` and then configuring Trusted Publishers so no static token ever enters CI (note that npm may prompt per-package interactive 2FA when bootstrapping several packages), or **(b)** using a temporary scoped bootstrap token in CI and revoking it afterward. Repeat this check whenever adding a **new platform sub-package** to an existing release.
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

### 4.3 Monorepos & Secondary Registries
- **Monorepos:** Use **Changesets** (`changesets/action`) or `pnpm publish -r --access public --tag "$NPM_TAG" --no-git-checks` in topological dependency order.
- **Optional Registries:** **JSR** (`npx jsr publish` with OIDC) for TS-native Deno/Bun/Node consumers, or **GitHub Packages** (`npm.pkg.github.com`) for private org packages.

---

## 5. npm Verification Checklist & Registry Query Pitfalls

- **Pre-publish:** All 4 pre-publish gates pass (`npm pack` inventory, `publint --strict`, `attw --pack`, clean-room install test); `NPM_TAG` matches channel rules; platform sub-packages (if any) built, smoke-tested, and bootstrapped for Trusted Publishing if newly added.
- **Prerelease-only package query pitfall:** Bare `npm view <pkg> versions --json` implicitly resolves `@latest` and can exit `0` with empty stdout when a package only has prerelease tags (e.g., `next`/`beta`) and no `latest` tag. Consider querying exact `<pkg>@<version>` for duplicate, retry-skip, visibility, and dist-tag checks, and a range selector (such as `<pkg>@>=0.0.0`) for stable monotonicity checks.
- **Post-publish & async staging propagation:** npm publish processing and CDN propagation can be asynchronous (sometimes briefly surfacing staging tags or taking several minutes rather than seconds). Consider polling platform sub-packages **concurrently** against a generous shared timeout budget with backoff before publishing the root meta-package, and keep publish steps idempotent (skipping versions already visible on npm) so retrying a failed job recovers cleanly. Confirm `npm view <pkg>@<ver> dist-tags` did not overwrite `latest` on a prerelease, verify `npm audit signatures` provenance (public repos), and confirm clean `npm install <pkg>@<ver>` succeeds.
