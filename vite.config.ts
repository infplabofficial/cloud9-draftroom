/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base so the same build works on Vercel, Cloudflare Pages, GitHub
// Pages project sites and any static file host without a rebuild.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // Bind explicitly to IPv4 so `npm run dev` and `vitest` work on machines
    // (and containers) where "localhost" does not resolve.
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2020',
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    reporters: ['default'],
  },
});
