import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Strip top-level MDX `import` statements while preserving `import` lines
 * inside fenced code blocks (backticks or tildes).
 */
function stripMdxImports(raw) {
  const lines = raw.split(/\r?\n/);
  const out = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && trimmed === marker) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      out.push(line);
      continue;
    }

    if (!inFence && /^import\s+.+\s+from\s+['"].+['"];?\s*$/.test(trimmed)) {
      continue;
    }
    out.push(line);
  }

  return `${out.join('\n').trim()}\n`;
}

async function walkMarkdownFiles(dir, baseDir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkMarkdownFiles(full, baseDir)));
    } else if (/\.(md|mdx)$/i.test(entry.name)) {
      files.push({ full, rel: path.relative(baseDir, full) });
    }
  }
  return files;
}

/**
 * Emit clean raw `<slug>.md` mirrors into `dist/` for every Starlight docs page.
 */
export default function markdownMirrors() {
  return {
    name: 'release-skills-markdown-mirrors',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const distDir = fileURLToPath(dir);
        const docsRoot = path.resolve(distDir, '..', 'src', 'content', 'docs');
        const files = await walkMarkdownFiles(docsRoot, docsRoot);

        let count = 0;
        for (const { full, rel } of files) {
          const raw = await readFile(full, 'utf8');
          const cleaned = stripMdxImports(raw);
          const slug = rel.replace(/\.(md|mdx)$/i, '').replace(/\\/g, '/');
          const target =
            slug === 'index'
              ? path.join(distDir, 'index.md')
              : path.join(distDir, `${slug}.md`);

          await mkdir(path.dirname(target), { recursive: true });
          await writeFile(target, cleaned, 'utf8');
          count += 1;
        }
        logger.info(`Emitted ${count} clean Markdown mirror(s).`);
      },
    },
  };
}
