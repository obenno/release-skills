---
title: Install and run release-skills
description: Install program-release and the optional github-ci skill across AI coding agents via npx skills add or manual copy, then verify discovery.
---

Install `release-skills` into a project workspace or your global agent skills directory. Both skills use the standard pure-Markdown `SKILL.md` + `references/` layout with zero Python or Node dependencies at runtime.

## Prerequisites

Confirm these requirements before installing:

- One supported AI coding agent: Antigravity, Claude Code, Codex, Gemini CLI, or Cursor.
- Internet access to npm and `github.com` for installation (`npx skills add` requires Node.js 18+; manual clone and copy requires `git`).
- A local project repository. Run workspace-local commands from your repository root so `.agents/skills/` resolves correctly.
- A POSIX shell (`bash` or `zsh`) for the copy and verification commands below (on Windows PowerShell, use `Copy-Item -Recurse` and `Get-ChildItem`).

## Install with the skills CLI

To install both `program-release` and `github-ci` directly from GitHub, run from your repository root:

```bash
npx skills add obenno/release-skills
```

To install only one standalone skill, pass `--skill`:

```bash
npx skills add obenno/release-skills --skill program-release -y
npx skills add obenno/release-skills --skill github-ci -y
```

To pin a specific release tag instead of tracking the default `main` branch, append `#v0.4.0`:

```bash
npx skills add 'obenno/release-skills#v0.4.0'
```

## Install manually without Node.js

Clone the repository into a temporary directory first:

```bash
git clone https://github.com/obenno/release-skills.git /tmp/release-skills
```

To install into a single repository workspace (`.agents/skills/`), run from your repository root:

```bash
mkdir -p .agents/skills
cp -r /tmp/release-skills/skills/program-release /tmp/release-skills/skills/github-ci .agents/skills/
```

To install globally across all repositories on your machine, copy into `~/.agents/skills/` (or `~/.gemini/config/skills/` for Gemini/Antigravity global discovery), including `github-ci` if you work with GitHub-hosted repositories:

```bash
mkdir -p ~/.agents/skills
cp -r /tmp/release-skills/skills/program-release /tmp/release-skills/skills/github-ci ~/.agents/skills/
```

## Verify skill discovery

Confirm that each installed folder contains `SKILL.md` and its `references/` directory (adjust `.agents/skills/` to `~/.agents/skills/` or `~/.gemini/config/skills/` for global installs, or check `github-ci/` if you installed only `github-ci`):

```bash
ls -la .agents/skills/program-release/SKILL.md .agents/skills/program-release/references/
```

Expected output lists `SKILL.md` and all eight reference files (`api.md`, `channels-and-security.md`, `cli.md`, `cross-platform.md`, `desktop.md`, `npm.md`, `other-targets.md`, `wasm.md`).

Start a new session in your AI coding agent and prompt it to profile your repository (or substitute `github-ci` if you installed only the CI companion):

```text
Inspect this repository with program-release and suggest a right-sized release plan before editing any files.
```

The agent reports detected program categories, platform scope (`platform-agnostic`, `single-platform`, or `cross-platform`), hosting environment, and a recommended release profile for your confirmation.

## Next steps

- Learn how faceted profiling and scale-adaptive ceremony work in [Release architecture and faceted profiling](/release-skills/concepts/release-architecture/).
- Explore Mode A and Mode B workflows in [Release software with program-release](/release-skills/skills/program-release/).
- Configure optional GitHub Actions CI in [Set up GitHub Actions CI with github-ci](/release-skills/skills/github-ci/).
