# DEVELOPMENT.md

## META
- Format: `<YYYY-MM-DDTHH:MMZ> <ID>[<Status><Area><Kind>]: D:<decision+why> | C:<invariants/contracts> | F:<files> | V:<validation @short-sha #issue> | L:<limits/next>`
- Status: `A` active, `X` superseded, `W` WIP; Area: `SKL` skills, `DOC` docs/research, `INF` repo/git; Kind: `F` feat, `R` refactor, `D` docs.

## STATE
- Repo: `obenno/release-skills` (MIT), branches `main` (release) + `dev` (integration).
- Skills: `skills/program-release/` (SKILL.md + 8 disclosed references), `skills/github-ci/` (optional GitHub Actions companion: SKILL.md + 2 disclosed references).
- Invariants: 100% repo-agnostic prose; zero runtime deps; faceted discovery + user confirmation before workflow edits; `github-ci` optional and suggested only for GitHub-hosted repos; all relative Markdown links verified.
- Open limits: No static docs website (`website/`) or CI workflow yet; follow-up if needed.

## LOG
- 2026-12-21T05:27Z INIT-01[A|SKL|F]: D:Scaffolded obenno/release-skills mirroring obenno/doc-skills with program-release (8 refs) and optional github-ci (2 refs) | C:Zero repo-specific leakage; all relative links valid; scale-adaptive faceted release guidance + optional github-ci | F:skills/program-release/**,skills/github-ci/**,research/**,README.md,LICENSE,NOTICE,.gitignore,DEVELOPMENT.md | V:link+hygiene audit pass (initial commit) | L:Add website/docs or self-CI in follow-up if desired
