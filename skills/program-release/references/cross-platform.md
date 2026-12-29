# Cross-Platform Build, Packaging & Verification Reference

Optional reference loaded **only when Step 1 selects a cross-platform scope** (multi-OS native builds or cross-OS smoke testing) or a **Linux native binary** requiring glibc/`RUNPATH` portability guarantees. Skip sections for OSes outside the confirmed target matrix.

---

## 1. Runner Matrix & Toolchain Discipline

### 1.1 Example GitHub-Hosted Native Matrix (Verify Current Runner Availability)
Runner labels, deprecations, and pool capacity change over time—verify current GitHub-hosted runner images before locking a matrix:
- **Tier-1 (native build + native smoke test):**
  - Linux x86-64: e.g., `ubuntu-24.04` (or older LTS if matching a glibc floor) → `x86_64-unknown-linux-gnu` (`.tar.gz`)
  - Linux ARM64: e.g., `ubuntu-24.04-arm` → `aarch64-unknown-linux-gnu` (`.tar.gz`)
  - macOS Apple Silicon: e.g., `macos-latest` (or a current pinned arm64 image) → `aarch64-apple-darwin` (`.tar.gz`). Note two operational trade-offs: (a) rolling `macos-latest` images compile with a newer SDK and can silently raise the Mach-O minimum OS version unless you set `MACOSX_DEPLOYMENT_TARGET` (e.g., `11.0`), and (b) both older pinned and rolling hosted macOS arm64 pools can periodically hit 15-minute runner-acquisition timeouts under capacity constraints (zero code defects). Keep matrix build jobs decoupled from `stage`/`publish` with multi-day artifact `retention-days` so `gh run rerun <id> --failed` reuses passing Linux/Windows artifacts; if hosted arm64 capacity is chronically congested, cross-compiling `aarch64-apple-darwin` on another macOS runner pool (e.g., Intel macOS while available, via `rustup target add aarch64-apple-darwin` / Xcode `-arch arm64`) is a fallback option, though native arm64 smoke testing remains preferable when runners are available.
  - Windows x86-64: e.g., `windows-2025` (or current Windows runner) → `x86_64-pc-windows-msvc` (`.zip`)
- **Tier-2 (add when target compatibility & tests are ready):**
  - `x86_64-apple-darwin` (cross-compiled on an Apple Silicon macOS runner, or an Intel runner while available)
  - `aarch64-pc-windows-msvc` (cross-compiled on Windows x64, or native Windows ARM64 runner)
  - `x86_64-unknown-linux-musl` / `aarch64-unknown-linux-musl` (static zero-libc binaries)

### 1.2 Toolchain & Workspace Hygiene
- **Avoid cross-OS dev-env overreach:** When a repo's local dev environment manager (e.g., Pixi, Conda, Nix) targets only one OS (e.g., `linux-64`), install pinned native toolchains directly on matrix runners (`rustup toolchain install <ver> --profile minimal`, `actions/setup-node`, `actions/setup-python`) instead of forcing the dev env onto macOS/Windows.
- **Uniform shell, platform-aware scripts:** Set `defaults: { run: { shell: bash } }` across all matrix runners for consistent CI steps, while keeping Node/Python packaging and test scripts explicitly platform-aware (`path.sep`, `.exe`, Windows shell rules).
- **Cache ≠ release artifact:** Key dependency caches (Cargo registry, npm/Python caches) by OS, arch, toolchain version, and lockfile hash. Always compile release binaries into a fresh scratch `--target-dir` outside the checkout and pass final archives exclusively as immutable SHA-256-verified artifacts.
- **Test the extracted final archive, never `target/release/`:** Follow `build → sign → pack → SHA-256 → extract to clean temp dir outside checkout → binary header + inventory + mode checks → smoke & regression suite on extracted binaries → upload → re-download & re-verify SHA-256 → publish exact bytes`.

---

## 2. Linux Binary Portability (glibc Floor, `RUNPATH` & Container Matrix)

### 2.1 The glibc Floor Trap
Compiling directly on `ubuntu-24.04` (glibc 2.39) typically emits symbols requiring `GLIBC_2.34+`, breaking startup on Ubuntu 20.04 (2.31), Ubuntu 18.04 (2.27), Debian 11, RHEL 8, and older HPC/lab clusters. Choose one explicit portability strategy:

1. **Oldest Supported LTS Runner** (e.g., `ubuntu-22.04` for a glibc 2.35 floor — simplest for desktop GUI bundles that link system WebKit/GTK libraries).
2. **Pinned Old-LTS Sysroot** (recommended for glibc 2.27–2.31 CLI portability on modern `ubuntu-24.04` / `ubuntu-24.04-arm` runners):
   - Download SHA-256-pinned `libc6`, `libc6-dev`, and `libgcc1` `.deb`s from official archives (`archive.ubuntu.com` for `amd64`, `ports.ubuntu.com` for `arm64`) and extract via `dpkg-deb -x` into a scratch sysroot (never `apt install` onto the runner).
   - **Sysroot gotcha 1 (host CRT & `libgcc_s` leak):** Passing `--sysroot` alone still links host GCC's `Scrt1.o` and host `libgcc_s.so`, pulling newer glibc symbols. Fix: include pinned `libgcc1`, create a sysroot-local `usr/lib/<triple>/libgcc_s.so -> lib/<triple>/libgcc_s.so.1` symlink, and pass `-Clink-arg=-B<sysroot>/usr/lib/<triple>/` + `-Lnative=<sysroot>/usr/lib/<triple>`.
   - **Sysroot gotcha 2 (absolute symlinks escape sysroot):** Extracted `.deb`s contain `/lib/<triple>/...` symlinks that resolve back to the host. Rewrite all absolute `/lib/*` symlinks inside the sysroot to relative paths before linking.
   - **Baseline CPU instruction set:** Pass `-Ctarget-cpu=x86-64` (amd64) or `-Ctarget-cpu=generic` (arm64) so host AVX/NEON extensions never crash older CPUs.
3. **Static `musl` (`*-unknown-linux-musl`):** Zero-libc portability for Alpine / `FROM scratch` containers, after verifying C-dependency compatibility and allocator/DNS/threading performance.

### 2.2 Conda / Pixi / Nix `RPATH` & `RUNPATH` Leakage
Compiler wrappers from Conda/Pixi/Nix inject absolute build-machine `RUNPATH` entries into ELF binaries. Smoke testing with `PATH=""` does **not** catch `RUNPATH`!
- Force the system linker (`CARGO_TARGET_<TRIPLE>_LINKER=/usr/bin/cc`) for Linux release archives.
- Enforce an ELF dynamic/versioning gate via `LC_ALL=C /usr/bin/readelf --version-info --wide --dynamic <bin>`:
  - Reject any `(RPATH)` or `(RUNPATH)` entry.
  - Require explicit `GLIBC_*` version needs (fail closed if missing on glibc builds).
  - Assert every `GLIBC_X.Y[.Z]` `<=` the declared floor; reject `GLIBC_PRIVATE` or malformed tags.

### 2.3 Multi-Distro Container Smoke Matrix
Verify the **downloaded** final Linux archives on both `amd64` and `arm64` inside digest-pinned, network-disabled, read-only containers (`docker run --rm --network=none --read-only -e PATH=`) covering the declared floor through current LTS (e.g., Ubuntu 18.04, 20.04, 22.04, 24.04 + Rocky Linux 9):
- Inside each container, assert `getconf GNU_LIBC_VERSION` and `/etc/os-release` match the expected image so a mispinned digest cannot pass silently.
- Document that containers validate userland libraries (`glibc`/`libgcc_s`), not older physical host kernels.

---

## 3. Binary Header & Architecture Verification

Emulation layers (Rosetta, QEMU `binfmt_misc`, WoW64) can execute a mislabeled or wrong-architecture binary without error. Inspect executable headers directly in the archive verification gate:

- **ELF (Linux):** `\x7fELF`, class `2` (64-bit), data `1` (little-endian), `e_machine` (`62` = x86-64, `183` = AArch64).
- **Mach-O (macOS):** magic `0xfeedfacf` (64-bit LE), CPU type (`0x0100000c` = ARM64, `0x01000007` = x86-64), filetype `2` (`MH_EXECUTE`). When building on a newer rolling macOS runner while supporting older OS versions, consider also checking `minos` (e.g., via `otool -l` or `vtool`) against your declared `MACOSX_DEPLOYMENT_TARGET`.
- **PE (Windows):** `MZ` (`0x5a4d`), PE header offset at byte 60, `PE\0\0`, machine (`0x8664` = x64, `0xaa64` = ARM64), optional header magic `0x20b` (PE32+). If auditing imported DLLs (e.g., via `objdump -p` to ensure zero leaked MinGW/C++/VCRUNTIME DLLs), watch for two common traps: (a) large static C++ PE dumps can exceed Node `spawnSync`'s default 1 MiB `maxBuffer` (`ENOBUFS` — stream or raise `maxBuffer`), and (b) parse `DLL Name:` lines strictly against a closed OS/UCRT/API-set allowlist so DLL names containing spaces are not missed.
- **Validator test rule:** In unit tests for header validators, build a completely valid header first, assert acceptance, then mutate **only** the CPU/architecture field and assert rejection (prevents missing magic bytes from masking broken CPU checks).

---

## 4. macOS Cross-Platform Pitfalls

- **APFS enforces valid UTF-8 filenames:** Linux ext4 allows arbitrary non-UTF-8 byte sequences in filenames (e.g., `0xff`), whereas macOS APFS rejects them at `create`/`open` with `EILSEQ`/`EINVAL`. Gate invalid-UTF-8 *filesystem* test fixtures on macOS to valid multi-byte UTF-8 (e.g., `ref-λ.fa`) while keeping invalid-UTF-8 `argv` tests active.
- **AppleDouble metadata & deployment target:** When packing with macOS BSD `tar` (if not using Python `tarfile`), pass `COPYFILE_DISABLE=1` to suppress `._*` AppleDouble sidecar files. When building on rolling `macos-latest` runners, consider explicitly setting `MACOSX_DEPLOYMENT_TARGET` so binaries remain compatible with older supported macOS releases.
- **Code signing & Gatekeeper:** Apple Silicon requires valid signatures (minimum ad-hoc); downloaded archives/apps need Developer ID signing + `notarytool` notarization to avoid Gatekeeper quarantine warnings (see [`desktop.md`](desktop.md) / [`cli.md`](cli.md)).

---

## 5. Windows Cross-Platform Pitfalls

- **`CreateProcessW` 32,767 UTF-16 command-line limit:** Tests passing ~32 KiB ASCII arguments pass on Unix (`ARG_MAX` is MiB) but fail to spawn on Windows. Use stdin/file inputs, or substitute multi-byte UTF-8 characters (e.g., `\u{00a0}` = 2 UTF-8 bytes / 1 UTF-16 unit) when testing raw UTF-8 byte limits via CLI args on Windows.
- **Path containment & case-insensitivity:** Never check directory containment with `candidate.startsWith(root + '/')`—it breaks on backslashes (`\`) and case-insensitive Windows drive paths. Canonicalize with `realpathSync` and evaluate platform-aware `path.relative(parent, candidate)` (unit-tested with both `path.posix` and `path.win32`).
- **Preserve `SystemRoot` under minimal `PATH`:** Running with `env: { PATH: '' }` works on Unix but breaks DLL resolution and Winsock on Windows. Preserve `{ SystemRoot: process.env.SystemRoot, PATH: '' }` on `win32`.
- **Spawning `.cmd` shims & file-lock cleanup:** Spawning `npm` via `execFile` on Windows requires `npm.cmd` and `{ shell: true }` (modern Node rejects shell-less `.cmd` spawns with `EINVAL`). Delete temporary directories with retries (`{ recursive: true, force: true, maxRetries: 5, retryDelay: 100 }`) after awaiting child/Worker exit to survive transient `EBUSY`/`EPERM` handle locks.
- **Line endings, `sha256sum` & raw-byte checks:** Commit `.gitattributes` with `* text=auto eol=lf` (plus binary rules as needed) so Windows `core.autocrlf` never corrupts checksums, `.sh`/`.patch` files, or LF-strict fixtures. Native Windows tools (such as Python stdout) can emit `\r\n` that breaks `grep -Fxq` unless `\r` is stripped; MSYS2 `sha256sum` can emit a `*` binary marker (`<hash> *<file>`) instead of two spaces; and text-mode shell tools can silently normalize CRLF, so consider checking raw bytes when verifying LF-only CLI outputs. In PowerShell scripts/docs needing UTF-8 LF without BOM, consider `[IO.File]::WriteAllText(...)` rather than `Out-File` / `>`.
- **Windows Store `python3` alias stub:** `command -v python3` can match Windows' Microsoft Store App Execution Alias stub, which fails when invoked—verify usability with `python3 --version` (or equivalent).
- **Win32 resource compilers (`rc.exe` / `windres`) & CI parity:** If embedding manifests or `VERSIONINFO`, select Windows SDK `rc.exe` by **host** architecture (not target arch); GNU `windres` can fail when `TMPDIR` or paths contain spaces (options include `--use-temp-file` and invoking from the resource directory with relative paths, plus `-c 65001` for UTF-8 `.rc` files). If a build script degrades missing resource tools to a warning locally, consider enforcing a strict opt-in env flag in both PR CI and release builds so breakage surfaces before release day.
- **Verbatim `\\?\` paths & MSYS2 path translation:** Canonicalized Windows paths (`\\?\C:\...`) can confuse external C/MinGW tools, but blindly stripping `\\?\` breaks long paths (`>= 248` chars), trailing dots/spaces, and reserved DOS device names (`CON`, `NUL`, `COM1`, etc.). When mixing Windows runners with MSYS2 bash steps, convert Windows paths (e.g., `RUNNER_TEMP`) with `cygpath -u` where needed.
- **Real `.zip` archive tests:** When testing Windows archive verifiers, exercise real `.zip` fixtures (including malformed ZIPs) rather than substituting `.tar.gz`.

---

## 6. Deterministic Archiving, Umask & Clean-Consumer Smoke Testing

- **Eliminate host `tar`/`zip` flag drift:** GNU `tar`, BSD `tar`, and Windows `tar.exe` disagree on `--mtime`, `--owner`, `--sort`, and symlinks. Pack with Python stdlib `tarfile` (`USTAR_FORMAT`, `uid=gid=mtime=0`, `uname=gname=''`) and `zipfile` (sorted `rglob`, `ZIP_DEFLATED`, POSIX forward-slash arcnames) for reproducible cross-OS archives.
- **Explicit permissions (umask isolation):** Never rely on ambient runner umask (`002`/`022`/`077`). Explicitly `chmod` directories (`0755`), executables (`0755`), and docs/data (`0644`) before packing and assert exact modes on extraction.
- **Fail-closed extraction:** Read the archive into memory, verify SHA-256 first, validate **every** member (rejecting symlinks, duplicates, unexpected files, path traversal, or wrong modes), then write only the verified allowlisted paths to disk.
- **Clean-consumer smoke conditions:**
  1. Extract strictly outside the repo checkout into a path **containing spaces** (e.g., `clean install`).
  2. Execute binaries with empty `PATH` (preserving `SystemRoot` on Windows) and `LC_ALL=C`.
  3. Assert **both** happy-path output (non-empty, schema-valid, exit `0`) **and** invalid-input failure (empty stdout, valid typed error on stderr, exit `1`)—never accept "exit 0 with empty output".
  4. When comparing multi-field golden/oracle outputs, assert exact ordered field names (`deepEqual(actualFields, expectedFields)`), not just total comparison count.
- **Cross-OS tarball integrity across differing gzip implementations:** Gzip bytes can vary across OSes and zlib versions. When stripping/restoring or verifying tarballs across OS runners, bind the **uncompressed USTAR tar stream SHA-256** and operate strictly on parsed USTAR member byte ranges (never raw `Buffer.indexOf` searches).
- **Hermetic source archives & offline rebuild checks (when exporting source tarballs):** To avoid leaking uncommitted edits, symlinks, local git hooks, or signing config into a distributed source archive (e.g., copyleft Corresponding Source), options include isolating from a clean snapshot (`git clone --local --no-hardlinks --no-checkout` or `cp -RH` for non-git trees), overriding git config (`-c commit.gpgsign=false -c core.hooksPath=/dev/null -c core.autocrlf=false`), creating reproducible trees/archives (`git write-tree` / `commit-tree` / `archive` + `gzip -n`), and optionally verifying an offline build directly from the exported tarball outside the repo checkout.
