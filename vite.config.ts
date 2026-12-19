import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  // در بیلد تولیدی، پروژه زیر مسیر /AZBio/ در GitHub Pages منتشر می‌شود.
  base: command === 'build' ? '/AZBio/' : '/',
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
  },
}));
