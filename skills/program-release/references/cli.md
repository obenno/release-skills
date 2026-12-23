# CLI Tool Release Reference

Applies to **Rust**, **Go**, **Zig/C/C++**, **JS/TS (Node/Bun/Deno)**, and **Python** command-line tools.

---

## 1. Platform Scope & Target Matrix

Select only the OS/architecture targets confirmed in Step 1 (`single-platform`, e.g., Linux-only `x86_64`+`arm64`, or `cross-platform` Tier-1/Tier-2). For multi-OS builds or Linux glibc/`RUNPATH` portability, follow [`references/cross-platform.md`](cross-platform.md):

- **Linux:** `x86_64-unknown-linux-gnu` / `aarch64-unknown-linux-gnu` (older LTS runner, pinned old-LTS glibc sysroot, or `cargo-zigbuild`) and/or `x86_64-unknown-linux-musl` / `aarch64-unknown-linux-musl` (static).
- **macOS:** `aarch64-apple-darwin` (current Apple Silicon runner; check runner availability and set `MACOSX_DEPLOYMENT_TARGET` if building on rolling `macos-latest`) and optional `x86_64-apple-darwin` (cross-compiled or Intel runner while available).
- **Windows:** `x86_64-pc-windows-msvc` (current Windows runner) and optional `aarch64-pc-windows-msvc`.

---

## 2. Language & Orchestration Profiles

### 2.1 Choosing an Orchestrator
- **`dist` (Axo / `cargo-dist`):** Turnkey default for **Rust** (and JS/TS) CLIs — generates GitHub Actions workflows, target matrices, shell/PowerShell/Homebrew/npm/MSI installers, and `cargo-binstall` metadata.
- **`GoReleaser v2`:** Gold standard for **Go** and strong polyglot option (Go, Rust, Zig, Python, TS) — single `.goreleaser.yaml` covering archives, `nfpm` (`.deb`/`.rpm`/`.apk`), Homebrew, Scoop, Winget, AUR, Docker/GHCR, Cosign, and SBOMs.
- **Custom GitHub Actions Matrix:** Preferred for **hybrid multi-target repos** (e.g., CLI + WASM + npm in one pipeline) or bespoke signing/attestation pipelines.

### 2.2 Language Build Flags
- **Rust:** Add dedicated release/dist profile (`lto = "thin"` or `true`, `codegen-units = 1`, `strip = "symbols"`). Inject version and Git SHA at build time (`CARGO_PKG_VERSION`, `VERGEN_*` or `option_env!`).
- **Go:** Build with `CGO_ENABLED=0`, `-trimpath`, and `-ldflags="-s -w -X main.version=${VERSION} -X main.commit=${SHA} -X main.date=${DATE}"` for deterministic static binaries.
- **JS/TS CLI:**
  - Pure JS: standard npm package with `"bin"` field (follow [`references/npm.md`](npm.md)).
  - Native binary distributed via npm: use platform-specific `optionalDependencies` (`os`/`cpu`/`libc` — see [`references/npm.md`](npm.md)); **never** download binaries inside a `postinstall` script.
  - Standalone zero-runtime executable: `bun build --compile` or `deno compile`.
- **Python CLI:** Publish standard wheels + sdist to PyPI via OIDC Trusted Publishing for `uv tool install <pkg>` / `uvx <pkg>` / `pipx install <pkg>`. Only bundle standalone executables (PyApp, Nuitka) when target users cannot have Python or `uv`.

---

## 3. Archive Contract, Completions & Signing

- **Naming:** `<tool>-<version>-<target>.tar.gz` (macOS/Linux) and `<tool>-<version>-<target>.zip` (Windows), extracting into a single top-level directory `<tool>-<version>-<target>/` (no tarbomb).
- **Contents:** Compiled executable + `LICENSE` + `README.md` + `CHANGELOG.md` + pre-generated shell completions (`completions/<tool>.bash`, `_<tool>`, `<tool>.fish`, `<tool>.ps1`) + man page (`man/<tool>.1`, generated e.g. via `clap_mangen` / Cobra `GenManTree`).
- **Checksums & Attestations:** Emit unified `SHA256SUMS` + `actions/attest-build-provenance` (SLSA L2/L3) + optional Cosign keyless `.bundle`.
- **macOS Signing:** Developer ID signing + `notarytool` notarization prevents Gatekeeper quarantine prompts on directly downloaded archives; if unsigned, document Homebrew install / quarantine caveat clearly.

---

## 4. CLI Distribution Channels

Only enable downstream channels that match the user audience; update package managers **after** the GitHub Release flips from draft to published (and if registry packages bundle third-party copyleft binaries whose Corresponding Source is hosted on GitHub Releases, consider publishing and anonymously verifying the GitHub Release *before* publishing those registry packages):

| Channel | Audience | Automation Pattern | Channel Behavior |
| :--- | :--- | :--- | :--- |
| **GitHub Releases** | All | Draft → Publish | Upstream archive + `SHA256SUMS` source of truth |
| **Shell / PowerShell Installer** | Unix / Windows | `curl -LsSf ... \| sh` / `irm ... \| iex` (e.g., `dist` generated) | Must verify SHA-256 against `SHA256SUMS`, respect `XDG_BIN_HOME`/`~/.local/bin`, support version/channel pinning and non-interactive CI flags |
| **Homebrew Tap** (`homebrew-<tap>`) | macOS / Linux | CI updates `Formula/<tool>.rb` via fine-grained PAT or GitHub App | Install bundled completions & man pages + `test do` block; update on `stable` only (optionally `<tool>@beta` or `head`) |
| **Scoop Bucket** (`scoop-<bucket>`) | Windows | CI updates `<tool>.json` or Scoop `autoupdate` | Portable `.zip` + `bin` shim + SHA-256 |
| **Winget** | Windows | `winget-releaser` PR to `microsoft/winget-pkgs` | Supports portable `.zip` and `.msi`/`.exe`; `stable` only |
| **crates.io + `cargo-binstall`** | Rust | OIDC Trusted Publishing + `[package.metadata.binstall]` in `Cargo.toml` | Allows instant prebuilt binary install (`cargo binstall <tool>`) with source fallback |
| **PyPI (`uvx`/`pipx`)** | Python | OIDC Trusted Publishing (`pypa/gh-action-pypi-publish`) | Maps prereleases to PEP 440 (`b1`, `rc1`) |
| **AUR (`<tool>-bin`)** | Arch Linux | Automated `PKGBUILD` + `.SRCINFO` push | Use `-bin` package name for prebuilt binaries |
| **Linux `.deb` / `.rpm`** | Debian / RHEL / CI | `nfpm` packages attached to GH Release (or Cloudsmith / Pages APT repo) | Includes completions and man pages in standard FHS paths |
| **OCI Image (`ghcr.io`)** | CI / Containers | Multi-arch `FROM scratch` / distroless wrapping the static musl/Go binary | Enables `docker run --rm ghcr.io/org/<tool>:vX.Y.Z` |

---

## 5. CLI Verification Checklist

- **Pre-publish (every confirmed matrix leg, on the extracted final archive):** Run applicable [`references/cross-platform.md`](cross-platform.md) checks (binary headers, `readelf` glibc/`RUNPATH` on Linux, fail-closed extraction into a spaced temp dir outside checkout, empty `PATH` + `SystemRoot` on Windows), assert `<binary> --version` matches `TAG_VERSION`, verify happy-path and typed error exit codes, and run multi-distro container smoke tests if a Linux portability floor is declared.
- **Post-publish:** Verify `gh release verify <tag>` and `sha256sum -c SHA256SUMS`; test clean install via each enabled channel (`brew install` / `cargo binstall` / `uvx` / installer script in a clean container / `docker run --rm ghcr.io/... --version`).
