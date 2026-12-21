---
title: Using release-skills with AI agents
description: Machine-readable endpoints (llms.txt, raw Markdown mirrors) and a single unified prompt for running release-skills across AI coding agents.
---

Every page on this site publishes machine-readable Markdown endpoints so AI coding agents can fetch exact guidance without scraping HTML navigation chrome.

## Machine-readable endpoints

Fetch the site index or any page directly as raw Markdown:

| Endpoint | Purpose |
|---|---|
| [`/release-skills/llms.txt`](/release-skills/llms.txt) | Concise site index listing every canonical page and description |
| [`/release-skills/llms-small.txt`](/release-skills/llms-small.txt) | Compact summary tuned for tighter context budgets |
| [`/release-skills/llms-full.txt`](/release-skills/llms-full.txt) | Complete combined documentation corpus in a single Markdown file |
| `<page-url>.md` (for example, [`/release-skills/skills/program-release.md`](/release-skills/skills/program-release.md)) | Per-page raw Markdown mirror advertised via `<link rel="alternate" type="text/markdown">` |

Each documentation page also provides **View .md**, **Copy .md**, and **llms.txt** actions in the header bar directly below the title.

## Unified agent prompt

Paste this prompt into Antigravity, Claude Code, Codex, Gemini CLI, or Cursor to run repository discovery and a release or CI workflow. The single prompt handles both release setup/execution and optional GitHub CI, with separate offline and online fallbacks:

```text
Inspect this repository before editing any files or pushing tags.
1. Load the installed `program-release` skill from `.agents/skills/program-release/SKILL.md`, `~/.agents/skills/program-release/SKILL.md`, or `~/.gemini/config/skills/program-release/SKILL.md` (offline fallback: read `skills/program-release/SKILL.md` from a local clone; online fallback: fetch https://obenno.github.io/release-skills/llms.txt).
2. Run Step 1 faceted discovery: identify all program categories, platform scope (`platform-agnostic`, `single-platform`, or `cross-platform`), branching model, and Git host from `git remote -v`.
3. Present a concise Discovery Summary + Recommended Release Profile (Lightweight, Standard, or Hardened) and ask me to confirm open choices before editing workflows or cutting tags.
4. Only if the repo is hosted on GitHub and I opt in, also load the optional `github-ci` skill (`.agents/skills/github-ci/SKILL.md`, `~/.agents/skills/github-ci/SKILL.md`, or `~/.gemini/config/skills/github-ci/SKILL.md`) for GitHub Actions CI setup, deadlock-free gates, and `actionlint` + `shellcheck` + `zizmor` hardening.
5. Never fabricate secrets or skip confirmation before pushing a release tag or publishing live.
```

## Offline and air-gapped usage

`program-release` and `github-ci` ship as pure Markdown files under `skills/program-release/` and `skills/github-ci/` with zero network calls or runtime packages required. After copying the folders into `.agents/skills/`, `~/.agents/skills/`, or `~/.gemini/config/skills/`, agents read `SKILL.md` and only the matching files under `references/` directly from disk.
