import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // `npm run dev` also starts the Firebase emulators, with Hosting on this port. The page's own host is
  // passed along for the server's same-origin check.
  server: { proxy: { '/api': { target: 'http://127.0.0.1:4173', changeOrigin: false } } },
});
