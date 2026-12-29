# Additional Program Categories Reference

Lightweight, target-specific release guidance for software categories beyond `desktop`, `cli`, `api`, `wasm`, and `npm` — aligned with faceted software profiling (`code-api`, `gui`, `workflow-pipeline`, `container-hpc`, `config-schema`, `scientific-method`, `data-artifact`). Load only the sections matching the repository.

---

## 1. Non-npm Language Libraries & SDKs (`code-api`)

- **Python / PyPI:** Build `sdist` + wheels (`uv build` or `python -m build`), validate with `twine check` (or `uv publish`), map prereleases to PEP 440 (`1.2.3b1`, `1.2.3rc1`), and publish via PyPI OIDC Trusted Publishing (`pypa/gh-action-pypi-publish`) or scoped tokens. For compiled extensions, use `cibuildwheel` / `maturin` only for the OS/arch scope confirmed in Step 1.
- **Rust / crates.io:** Set an explicit `include` allowlist in `Cargo.toml`, run `cargo package --list` and `cargo publish --dry-run` (plus `cargo-semver-checks` for public libraries), publish workspace crates in dependency order, and prefer crates.io Trusted Publishing (RFC 3691) when on GitHub Actions.
- **Go Modules:** Releases are Git-tag driven (`vX.Y.Z`, or `submod/vX.Y.Z` for multi-module repos); major versions `>= v2` must include `/vN` in `go.mod` module path. Because the Go Module Proxy caches tags permanently, never delete or move a published tag.
- **R Packages (CRAN / Bioconductor / R-universe):** Verify `R CMD check` cleanly and check `DESCRIPTION` version & `NEWS.md`; if specialized R release skills (`create-release-checklist`, `r-cran-extrachecks`) are installed, hand off CRAN-specific checks to them. For **R-universe**, update the pinned tag/branch ref in `<owner>.r-universe.dev`'s `packages.json` *after* pushing the Git tag, then verify via the R-universe JSON API (`RemoteRef`, `RemoteSha`, `_status`, binary counts) while expecting periodic (~hourly) sync/build lag (and note that HTML package pages may return `403` to bare automated fetches).
- **Conda / Bioconda:** Publish the upstream source tarball/tag first, then update the recipe version + SHA-256 (`conda-forge` autotick PR or `bioconda-recipes` PR) once the upstream release URL is live.

---

## 2. Web Frontends & Browser / IDE Extensions (`gui`)

- **Web Apps / SPAs / Static Sites:**
  - Build once with content-hashed static assets (`immutable` cache headers) and short/no-cache HTML entrypoints; deploy atomically (CDN/Pages/Cloudflare/Vercel/Netlify/S3+CloudFront) so rollback is an instant pointer revert to the previous deployment.
  - Run build + link/asset/smoke checks *before* promoting to production; separate `preview`/`staging` URLs from `production`.
- **Browser Extensions (Chrome Web Store, Firefox AMO, Edge):**
  - Keep `manifest.json` `version` strictly monotonic (note: stores require numeric dot-separated versions and ignore SemVer prerelease suffixes — use `version_name` for display).
  - Package clean `.zip` excluding source/dev files, submit source archive when minification/bundling is used (required by AMO), and account for human store review lead time in release scheduling.
- **IDE / Editor Extensions (VS Code Marketplace, Open VSX):**
  - Publish with `vsce package` / `vsce publish` (and `ovsx publish` for Open VSX). Use VS Code's built-in `--pre-release` track (conventionally odd minor versions for prerelease, even minor for stable) rather than publishing unstable builds to default users.

---

## 3. Workflow Pipelines & Container / HPC Software (`workflow-pipeline` / `container-hpc`)

- **DAG Pipelines (Nextflow, Snakemake, WDL, CWL, ETL):**
  - Treat Git tags (`vX.Y.Z`) as the primary release artifact (runners pull exact tags via `-r vX.Y.Z`).
  - Pin every process container image or Conda environment (`@sha256:` digest or pinned version + lockfile) — never ship `:latest` in a tagged pipeline release.
  - Gate releases on a fast, deterministic toy test profile (e.g., `-profile test`) verifying expected outputs and QC summaries without downloading massive reference databases.
- **HPC Containers (Singularity / Apptainer `.sif`, OCI):**
  - Build and push multi-arch or target-arch OCI images (`linux/amd64`, optional `linux/arm64`) with non-root permissions and pinned base layers; document offline `.sif` pull/build (`apptainer pull docker://...`) and air-gapped cache steps when targeting HPC clusters.

---

## 4. Plugins, Config Schemas & Agent Skills (`config-schema`)

- Declare explicit **host compatibility bounds** (host tool/API version range) alongside the plugin/schema version.
- Validate all shipped schemas, manifests, frontmatter, and example configs against the host validator or JSON Schema before tagging.
- Follow SemVer for breaking schema/config changes (removing/renaming keys, tightening required fields) and include concise migration notes in the changelog.
- Keep release ceremony light: clean Git tag + changelog + optional archive/registry upload is usually sufficient.

---

## 5. Scientific, Data & ML Releases (`scientific-method` / `data-artifact`)

- **Separate heavy data/weights from code:** Host large reference databases, corpora, or model weights in dedicated versioned storage (Zenodo, Hugging Face Hub, OSF, S3/R2, or registry artifacts) referenced by a pinned version + `SHA256SUMS` manifest inside the code repo, keeping code packages small and legally clean.
- **Citation & Archival:** Keep `CITATION.cff` version/date synced with the version SSOT; enable DOI minting (e.g., Zenodo GitHub integration or manual archive upload) on `stable` releases when academic citation matters.
- **Reproducibility Gate:** Verify pinned random-seed/golden-fixture outputs and document scope/qualification boundaries (and non-clinical/research-only disclaimers where applicable) in release notes.
