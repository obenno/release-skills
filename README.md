# Release Engineering Agent Skill Suite

Portable, framework-agnostic Agent Skills (`SKILL.md`) for designing, setting up, auditing, cutting, verifying, and rolling back software releases across any program category—libraries and SDKs, CLI tools, desktop and web UIs, browser/IDE extensions, backend APIs and hosted services, WebAssembly, workflow/HPC pipelines, plugins/schemas, scientific/data software, and hybrid multi-target repositories—with an optional GitHub Actions CI companion sub-skill.

## Choose a skill or install the full suite

Each skill lives inside its own self-contained folder under `skills/` with bundled disclosed references (zero Python or Node runtime dependencies), so you can install the full suite or pick either skill standalone.

| Skill | Standalone? | Primary Job | Disclosed References |
|---|---|---|---|
| [`program-release`](./skills/program-release/SKILL.md) | Yes (host-agnostic; suggests `github-ci` only on GitHub repos) | Profile any codebase via faceted discovery, auto-suggest a right-sized release plan (Lightweight / Standard / Hardened), configure version SSOT, channels, builds, signing, and registries, or cut/verify/roll back a release | `channels-and-security`, `cross-platform`, `desktop`, `cli`, `api`, `wasm`, `npm`, `other-targets` |
| [`github-ci`](./skills/github-ci/SKILL.md) | Yes (optional GitHub-hosted companion) | Design, harden, optimize, or debug `.github/workflows/*.yml`: deadlock-free required status check gates, Rulesets & `merge_group`, caching, build-once artifact handoffs, SHA pinning, `actionlint` + `shellcheck` + `zizmor`, and executable workflow guard tests | `security-and-gates`, `performance-and-patterns` |

## Install across AI coding agents

Both skills follow the pure-Markdown `SKILL.md` + `references/` layout supported by Antigravity, Claude Code, Codex, Gemini CLI, and Cursor.

Install directly from GitHub with the `skills` CLI:

```bash
npx skills add obenno/release-skills
npx skills add obenno/release-skills --skill program-release -y
npx skills add obenno/release-skills --skill github-ci -y
```

Or copy into a project workspace (`.agents/skills/`) or global skills directory (`~/.agents/skills/`):

```bash
mkdir -p .agents/skills
cp -r skills/program-release skills/github-ci .agents/skills/
```

## Release & optional CI flow

`program-release` inspects the repository first, suggests a right-sized release profile for confirmation, loads only the references matching the confirmed targets and platform scope, and optionally recommends `github-ci` when the repository is hosted on GitHub.

```mermaid
flowchart LR
    P1["1. Faceted Discovery<br/>& Auto-Suggest"] --> P2["2. Confirm Targets,<br/>Platform & Channels"]
    P2 --> P3["3. Load Matching<br/>Disclosed References"]
    P3 --> P4["4. Setup / Audit<br/>or Cut / Verify"]
    P2 -. "Optional (GitHub repos)" .-> CI["github-ci<br/>Workflows, Gates & Lint"]
    CI -.-> P4
```

## Repository structure

| Path | Contents |
|---|---|
| `skills/program-release/` | Main `SKILL.md` spine plus 8 disclosed references (`channels-and-security.md`, `cross-platform.md`, `desktop.md`, `cli.md`, `api.md`, `wasm.md`, `npm.md`, `other-targets.md`) |
| `skills/github-ci/` | Optional GitHub Actions CI `SKILL.md` plus `security-and-gates.md` and `performance-and-patterns.md` |
| `research/` | Background exploration notes for release engineering and GitHub Actions CI best practices |

## License

MIT License — see [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE).
