import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // `npm run dev` also starts the API worker on this port. The original host is kept for its same-origin check.
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
});
