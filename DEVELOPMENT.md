# DEVELOPMENT.md

## META
- Format: `<YYYY-MM-DDTHH:MMZ> <ID>[<Status><Area><Kind>]: D:<decision+why> | C:<invariants/contracts> | F:<files> | V:<validation @short-sha #issue> | L:<limits/next>`
- Status: `A` active, `X` superseded, `W` WIP; Area: `SKL` skills, `DOC` docs/research/website, `INF` repo/git/CI; Kind: `F` feat, `R` refactor, `D` docs.

## STATE
- Repo: `obenno/release-skills` (MIT), branches `main` (release-only for `skills.sh`, latest tag `v0.1.0` @ `6ef63df`) + `dev` (integration); active feature branch `feat/docs-website`.
- Skills: `skills/program-release/` (SKILL.md + 8 disclosed references), `skills/github-ci/` (optional GitHub Actions companion: SKILL.md + 2 disclosed references).
- Docs site: Isolated Astro 7 + Starlight 0.43 site in `website/` (`base: '/release-skills'`, `starlight-llms-txt`, custom `markdown-mirrors.mjs`, client-side Mermaid with light/dark observer, `View/Copy Markdown` bar) + `.github/workflows/docs.yml` + repo guides in `docs/`.
- Invariants: 100% repo-agnostic skill prose; zero runtime deps for skills; faceted discovery + user confirmation before edits; `github-ci` optional (GitHub repos only); all Markdown links, frontmatter descriptions (50–160 chars), `llms*.txt`, `.md` mirrors, and Chromium Mermaid renders verified.
- Open limits: GitHub Pages (`github-pages` environment + `main` deployment) activates after merging `feat/docs-website` -> `dev` -> `main` (and setting repo homepage URL via `gh repo edit`).

## LOG
- 2026-12-21T06:10Z DOCS-01[A|DOC|F]: D:Drafted docs/ guides + isolated Astro 7 Starlight website/ + hardened docs.yml mirroring obenno/doc-skills using doc-writing & doc-audit | C:0 astro check errors; all 9 pages audited & 12 blocking + 13 medium + 11 minor doc-audit items fixed; Chromium Mermaid viewBoxes <=500px wide in light+dark | F:docs/**,website/**,.github/workflows/docs.yml,README.md,DEVELOPMENT.md | V:npm run build+Chromium screenshots+doc-audit+link/hygiene pass (feat/docs-website) | L:Merge feat/docs-website -> dev -> main, enable Pages, sync repo homepage URL
- 2026-12-21T05:56Z REL-01[A|INF|F]: D:Tagged v0.1.0 on main & published GitHub Release so skills.sh tracks release-only main while WIP stays on dev | C:main default branch; tags immutable | F:- | V:git push origin v0.1.0 + gh release create v0.1.0 @6ef63df | L:Cut v0.2.0 when docs website merges to main
- 2026-12-21T05:27Z INIT-01[A|SKL|F]: D:Scaffolded obenno/release-skills mirroring obenno/doc-skills with program-release (8 refs) and optional github-ci (2 refs) | C:Zero repo-specific leakage; all relative links valid; scale-adaptive faceted release guidance + optional github-ci | F:skills/program-release/**,skills/github-ci/**,research/**,README.md,LICENSE,NOTICE,.gitignore,DEVELOPMENT.md | V:link+hygiene audit pass @6ef63df | L:Add website/docs or self-CI in follow-up if desired
