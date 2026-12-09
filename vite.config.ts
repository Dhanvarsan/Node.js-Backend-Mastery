import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// SPA: `appType: 'spa'` (default) makes the dev/preview server fall back to index.html,
// so refreshing /lessons/:slug works. Production hosts need the same fallback rule.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
