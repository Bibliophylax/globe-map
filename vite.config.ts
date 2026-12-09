import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Plain static build -> ./dist (what Cloudflare Pages serves).
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500, // maplibre-gl is large by nature
  },
});
