# WebAssembly (WASM) Release Reference

WebAssembly has **two distinct release tracks**. Identify which track(s) the repository targets before configuring builds or channels:
- **Track A — Browser / Universal JS-Bound WASM** (`wasm32-unknown-unknown`, Emscripten): libraries for browsers, Node, Bun, Deno, Web Workers, or Rust web apps.
- **Track B — WASI Preview 2 / Component Model** (`wasm32-wasip2` + WIT): server/edge components for Wasmtime, wasmCloud, Spin, Fastly, or polyglot plugins.

---

## Track A: Browser / Universal JS-Bound WASM

### A1. Build & Optimization Pipeline
- **Tooling choice:** The legacy `rustwasm` GitHub org was archived/sunset (though `wasm-bindgen` and `wasm-pack` moved to new maintainers). For production npm libraries needing clean multi-entry `exports` and zero bloat, prefer a **direct scriptable pipeline** (`cargo` → `wasm-bindgen-cli` → `wasm-opt`) over `wasm-pack`. For full Rust SPAs (Leptos/Yew/Dioxus), use **Trunk** or **Vite (`vite-plugin-wasm`)**.
- **Rust release profile:** Set `opt-level = "z"` or `"s"` (or `3` for compute-heavy kernels), `lto = true`, `codegen-units = 1`, `panic = "abort"`.
- **Exact `wasm-bindgen-cli` version pin:** Install `wasm-bindgen-cli` matching the **exact** `wasm-bindgen` version in `Cargo.lock` (version mismatch fails builds).
- **`wasm-opt` + Rust ≥ 1.82 feature flags:** Rust 1.82+ enables `bulk-memory` and `nontrapping-float-to-int` by default on `wasm32-unknown-unknown`. Always pass explicit flags to `wasm-opt` (or use current Binaryen):
  ```bash
  wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int \
    pkg/mod_bg.wasm -o pkg/mod_bg.wasm
  ```
- **Size budget gate:** Record raw, gzip, and brotli `.wasm` sizes in CI and fail on unexpected bloat regressions.

### A2. Packaging, Entry Points & Runtime Constraints
- **Module target & wrappers:** Prefer `wasm-bindgen --target web` (ESM + `WebAssembly.instantiateStreaming` via `new URL('./mod_bg.wasm', import.meta.url)`), fronted by clean ESM entry points in `package.json` `"exports"` (`browser`, `node`, `worker`, `default`) plus an explicit `init(wasmBytesOrUrl)` override for custom bundlers, Cloudflare Workers, and strict CSP hosts.
- **SIMD & Threads (optional dual builds):**
  - If shipping SIMD (`-C target-feature=+simd128`), pair it with a baseline `.wasm` fallback selected via runtime feature detection.
  - If using WASM threads (`SharedArrayBuffer` + atomics), document mandatory cross-origin isolation headers (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`).
- **Hosting & Security Contract:** Document `Content-Type: application/wasm`, CSP `'wasm-unsafe-eval'`, optional `.wasm` SHA-256 verification, and reverse-proxy rules for pre-compressed `.wasm.gz`/`.wasm.br` assets (disable double-gzip on pre-compressed verified assets).

### A3. Track A Distribution Channels
- **Primary:** **npm** — follow every validation, OIDC Trusted Publishing, and `--tag` channel rule in [`references/npm.md`](npm.md).
- **Secondary:** **GitHub Releases** tarball containing `.wasm`, JS glue, `.d.ts`, `LICENSE`, `README.md`, and `SHA256SUMS` + attestation for non-npm/vendored/CDN consumers.

---

## Track B: WASI Component Model (`wasm32-wasip2` + WIT)

### B1. Build & Interface Governance
- Compile with `cargo build --target wasm32-wasip2 --release` (or `cargo-component`, `jco`, TinyGo `-target=wasip2`).
- Validate every built component with `wasm-tools validate --features all component.wasm` and optimize with `wasm-opt` where supported.
- Version WIT packages strictly with SemVer (`namespace:pkg@X.Y.Z`) and check WIT interface compatibility before non-major releases.

### B2. Track B Distribution Channels (OCI via `wkg`)
- **Primary (OCI Registry):** Publish components and WIT packages as OCI artifacts to GHCR, Docker Hub, or `wa.dev` using **`wkg` (`wasm-pkg-tools`)**:
  ```bash
  wkg oci push "ghcr.io/${ORG}/${PKG}:${VERSION}" target/wasm32-wasip2/release/component.wasm
  ```
- **Signing & Attestation:** Sign the pushed OCI digest with **Sigstore Cosign** keyless (OIDC) and attach SBOM/provenance identically to container images.
- **Secondary:** Attach the `.wasm` component, WIT files, and `SHA256SUMS` to the GitHub Release for offline/direct runtime use.

---

## WASM Verification Checklist

- **Track A:** `wasm-bindgen-cli` matches `Cargo.lock`; `wasm-opt` completes cleanly; `.wasm` loads and executes real test cases in **Node** AND **headless browser/bundler** (e.g., Playwright/Vitest browser or Vite build); `publint --strict` and `attw --pack` pass; compressed `.wasm` size stays within budget.
- **Track B:** `wasm-tools validate` passes; component executes in target runtime (`wasmtime` / `spin` / `wasmcloud`); `wkg oci pull` + `cosign verify` succeed on the published OCI artifact.
