import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: Record<string, string | undefined> }; // no @types/node needed

// Plain static build -> ./dist, servable by any static host.
// BASE_PATH is the URL prefix the site lives under: '/globe-map/' on GitHub Pages (set by the workflow),
// '/' (the default) on Vercel, Netlify, S3 + CloudFront or a custom domain.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  worker: { format: 'es' }, // the Paleo Earth tile workers are ES modules
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500, // maplibre-gl is large by nature
  },
});
