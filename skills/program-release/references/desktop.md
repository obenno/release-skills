# Desktop App Release Reference

Applies to **Tauri v2**, **Electron** (`electron-builder` / Electron Forge), and native desktop apps (Swift, Qt, Rust/C++). Pair with [`references/cross-platform.md`](cross-platform.md) for cross-OS packaging, header checks, and Windows/macOS runner pitfalls.

---

## 1. Build Matrix & Runner Trade-offs

Wire only the OS(es) confirmed in Step 1 (single-OS desktop app or multi-OS cross-platform desktop app), and verify current GitHub-hosted runner labels and deprecations before locking a matrix:

| Platform | Target Architecture(s) | Example GitHub Actions Runner | Bundle Formats | Key Trade-offs |
| :--- | :--- | :--- | :--- | :--- |
| **macOS** | `aarch64-apple-darwin`, `x86_64-apple-darwin` (or Universal) | **`macos-latest`** (arm64) or current pinned arm64 runner | `.dmg`, `.app.tar.gz` (updater), `.pkg` (MDM/enterprise) | Older pinned macOS arm64 pools can experience queue starvation while rolling `macos-latest` raises the SDK version—consider setting `MACOSX_DEPLOYMENT_TARGET` explicitly to preserve older macOS support. Cross-compile `x86_64-apple-darwin` on arm64 (or build Universal via `--target universal-apple-darwin` / `lipo`) as Intel runners retire. |
| **Windows** | `x86_64-pc-windows-msvc` (+ `aarch64-pc-windows-msvc`) | Current Windows runner (e.g., `windows-2025` / `windows-latest`) | NSIS `.exe` (auto-updater friendly) + WiX `.msi` (enterprise GPO) | Keep NSIS for direct user auto-updates; add MSI if enterprise deployment is needed. |
| **Linux** | `x86_64-unknown-linux-gnu` (+ `aarch64-unknown-linux-gnu`) | Oldest supported LTS runner (e.g., **`ubuntu-22.04`** while available) | `.AppImage`, `.deb`, `.rpm`, Flatpak | Building GUI bundles on a newer Ubuntu runner links a newer glibc/WebKit floor and can break older LTS distros unless you intentionally raise the OS floor or isolate the sysroot. |

---

## 2. Code Signing & Notarization

### 2.1 macOS (Developer ID + Hardened Runtime + Notarization)
Unsigned macOS builds trigger Gatekeeper blocks ("is damaged and can't be opened") and break Squirrel.Mac / Tauri auto-updates.

- **Certificate:** Export **Developer ID Application** (and Developer ID Installer if shipping `.pkg`) as base64 `.p12`. Import into an **ephemeral keychain** per CI run and delete the keychain in `if: always()`.
- **Hardened Runtime & Entitlements:** Enable hardened runtime (`--options runtime`) and commit a minimal `entitlements.plist` (only required permissions: e.g., JIT for V8/Electron, network client, camera/mic if used).
- **Notarization:** Use **`xcrun notarytool`** (never legacy `altool`) authenticated with **App Store Connect API Key** (`APPLE_API_KEY` base64 `.p8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`) rather than personal Apple IDs.
- **Stapling:** Run `xcrun stapler staple` on the `.app`/`.dmg`/`.pkg` so Gatekeeper verifies offline.
- **Tauri v2 env vars:** `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` (or `APPLE_ID` / `APPLE_PASSWORD` / `APPLE_TEAM_ID`).
- **Electron (`electron-builder` / `@electron/notarize`):** Set `mac.hardenedRuntime: true`, `mac.gatekeeperAssess: false`, `mac.entitlements`, `CSC_LINK`, `CSC_KEY_PASSWORD`, and `notarize` via App Store Connect API key.

### 2.2 Windows (Cloud HSM Signing)
CA/B Forum FIPS 140-2 Level 2 rules eliminated exportable `.pfx` keys for modern OV/EV certs. Use cloud HSM signing:
- **Primary:** **Azure Artifact Signing** (formerly Azure Trusted Signing) authenticated via Azure OIDC / service principal (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` or OIDC federated credential + endpoint/account/profile).
  - **Tauri v2:** Install `dotnet tool install -g --prerelease sign` and wire `bundle.windows.signCommand`:
    ```json
    {
      "bundle": {
        "windows": {
          "signCommand": "sign code artifact-signing --timestamp-url http://timestamp.acs.microsoft.com --artifact-signing-endpoint %AZURE_SIGNING_ENDPOINT% --artifact-signing-account %AZURE_SIGNING_ACCOUNT% --artifact-signing-certificate-profile %AZURE_SIGNING_PROFILE% %1"
        }
      }
    }
    ```
  - **Electron:** Wire Azure Artifact Signing via `electron-builder` custom `win.sign` hook (`sign` CLI / `jsign` / Microsoft Trusted Signing action).
- **Alternatives:** **SignPath** (free tier for eligible OSS), DigiCert KeyLocker, SSL.com eSigner. Always include an RFC 3161 timestamp server so signatures stay valid after cert expiry.

### 2.3 Explicit Unsigned Fallback Mode (Early / Unfunded OSS)
When signing secrets are not yet provisioned, gate signing cleanly via an explicit mode (e.g., `SIGNING_MODE=unsigned`) instead of hard-failing or silently pretending to sign:
- Skip signing/notarization steps when `SIGNING_MODE=unsigned`.
- Automatically append an unsigned-build advisory to release notes (macOS Gatekeeper quarantine / Homebrew `--no-quarantine`, Windows SmartScreen warning) and list the exact secrets needed to promote to signed mode in the Human Setup Checklist.

---

## 3. Auto-Updater & Multi-Channel Architecture

### 3.1 Tauri v2 (`tauri-plugin-updater`)
- **Cryptographic signing:** Generate an Ed25519 minisign keypair (`tauri signer generate -w ~/.tauri/app.key`). Embed the public key in `tauri.conf.json` (`plugins.updater.pubkey`); store `TAURI_SIGNING_PRIVATE_KEY` (+ optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) in the protected CI release environment.
- **Channel isolation:** Never overwrite a single global `latest.json` from prerelease builds. Partition static manifests by channel (S3 / R2 / GitHub Pages / release server):
  - `https://releases.example.com/<app>/stable/latest.json`
  - `https://releases.example.com/<app>/beta/latest.json`
  - `https://releases.example.com/<app>/nightly/latest.json`
- **Client switching:** Configure `tauri-plugin-updater` endpoints dynamically from the user's opted-in channel setting.
- **Publish timing:** Generate and upload the channel's `latest.json` (combining every platform's `.sig` and final download URL) **only after** the GitHub Release is published and every asset URL returns HTTP 200.

### 3.2 Electron (`electron-updater`)
- `electron-builder` emits `latest.yml`, `latest-mac.yml`, `latest-linux.yml` (and `.blockmap` for differential updates) for stable releases, and `<channel>.yml` (`beta.yml`, `alpha.yml`) when `publish` channel is set to a prerelease channel.
- In client code, set `autoUpdater.channel = userChannel` and `autoUpdater.allowPrerelease = (userChannel !== 'latest')`.

### 3.3 Store vs Direct Builds
Mac App Store, Microsoft Store, Flathub, and Snapcraft **prohibit** self-updating binaries and enforce sandboxing. Maintain a separate build flag/profile (e.g., `--no-default-features` or `STORE_BUILD=1`) that strips the auto-updater plugin and adjusts entitlements/manifests for store submissions.

---

## 4. Distribution Channels

| Channel | Platform | Update Mechanism | Notes |
| :--- | :--- | :--- | :--- |
| **GitHub Releases** | All | Draft → Publish | Hosts installers, updater tarballs, `.sig` files, `SHA256SUMS`, attestations |
| **Homebrew Cask** | macOS | Custom `homebrew-tap` (`Casks/<app>.rb`) or `homebrew-cask` PR | Requires notarized app to avoid quarantine warnings; runs after GH Release is live |
| **Winget** | Windows | `winget-releaser` PR to `microsoft/winget-pkgs` | Submit signed NSIS `.exe` or `.msi` with exact SHA-256 |
| **Flathub / Snapcraft** | Linux | Flathub manifest PR / `snapcraft upload` | Preferred distro-agnostic Linux desktop store channel (Flathub first for most OSS) |
| **Mac App Store / MS Store** | macOS / Windows | Transporter (`iTMSTransporter`) / Partner Center | Separate sandboxed build without built-in auto-updater |

---

## 5. Desktop Verification Checklist

- **Pre-publish:** Every OS/arch installer builds and launches headless/smoke check; macOS bundle passes `codesign --verify --deep --strict --verbose=2` and `spctl -a -vv` (when signed); Windows binary passes `signtool verify /pa` (when signed); updater `.sig` files exist for every platform; version SSOT matches `tauri.conf.json` / `package.json` / `Info.plist`.
- **Post-publish:** All installer URLs and `SHA256SUMS` return HTTP 200; `gh release verify <tag>` passes; channel updater manifest (`<channel>/latest.json` or `<channel>*.yml`) returns HTTP 200 with valid version, URLs, and signatures; upgrading from `N-1` on a test machine succeeds cleanly.
