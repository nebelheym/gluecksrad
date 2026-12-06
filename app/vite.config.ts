import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// BASE is set by CI: '/gluecksrad/next/' until the switchover (see docs/ARCHITECTURE.md §7).
export default defineConfig({
  base: process.env.BASE ?? '/gluecksrad/next/',
  plugins: [react(), tailwindcss()],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
