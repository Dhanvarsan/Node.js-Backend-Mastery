import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** GitHub Pages project URL path for this repository. */
const pagesBase = '/Node.js-Backend-Mastery/';

// SPA: `appType: 'spa'` (default) makes the dev/preview server fall back to index.html,
// so refreshing /lessons/:slug works. Production hosts need the same fallback rule.
export default defineConfig(({ mode }) => {
  const forGitHubPages = mode === 'pages' || process.env.GITHUB_PAGES === 'true';

  return {
    base: forGitHubPages ? pagesBase : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        // GitHub Pages has no SPA rewrite; serve the app shell for unknown paths via 404.html.
        name: 'github-pages-spa-fallback',
        closeBundle() {
          if (!forGitHubPages) return;
          const index = resolve('dist/index.html');
          const notFound = resolve('dist/404.html');
          if (existsSync(index)) copyFileSync(index, notFound);
        },
      },
    ],
  };
});
