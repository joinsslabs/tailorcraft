import { copyFileSync, rmSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Bundles the server into functions/. Packages stay external and are installed by Firebase. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/firebase.ts',
    target: 'node22',
    outDir: 'functions',
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: 'firebase.js' } },
  },
  plugins: [
    {
      name: 'move-page',
      // The server adds the theme to the page, so Hosting must not find a copy to serve itself.
      closeBundle() {
        copyFileSync('dist/index.html', 'functions/page.html');
        rmSync('dist/index.html');
      },
    },
  ],
});
