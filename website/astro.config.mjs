import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLlmsTxt from 'starlight-llms-txt';
import markdownMirrors from './src/integrations/markdown-mirrors.mjs';

export default defineConfig({
  site: 'https://obenno.github.io',
  base: '/release-skills',
  integrations: [
    starlight({
      title: 'release-skills',
      description:
        'Portable Agent Skills for scale-adaptive software release engineering across all program categories, plus an optional GitHub Actions CI companion.',
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/obenno/release-skills',
        },
      ],
      editLink: {
        baseUrl: 'https://github.com/obenno/release-skills/edit/main/website/',
      },
      customCss: ['./src/styles/custom.css'],
      components: {
        Head: './src/components/Head.astro',
        PageTitle: './src/components/PageTitle.astro',
      },
      plugins: [
        starlightLlmsTxt({
          projectName: 'release-skills',
          description:
            'Portable pure-Markdown Agent Skills (program-release and optional github-ci) covering faceted release profiling, version SSOT, release channels, cross-platform builds, signing, registries, and GitHub Actions CI hardening.',
          customSelectors: {
            all: ['.sl-anchor-link', '.rs-md-ledger', '.rs-copy-btn'],
          },
          promote: ['index*', 'getting-started*', 'skills/**'],
        }),
      ],
      sidebar: [
        {
          label: 'Getting Started',
          items: [
            { label: 'Install & Quickstart', slug: 'getting-started' },
            { label: 'Release Architecture', slug: 'concepts/release-architecture' },
          ],
        },
        {
          label: 'Skills',
          items: [
            { label: 'program-release (Core)', slug: 'skills/program-release' },
            { label: 'github-ci (Optional)', slug: 'skills/github-ci' },
          ],
        },
        {
          label: 'AI Agents & Research',
          items: [
            { label: 'Using with AI Agents', slug: 'agents' },
            { label: 'Research & Design Notes', slug: 'research' },
          ],
        },
      ],
    }),
    markdownMirrors(),
  ],
});
