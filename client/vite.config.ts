import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // The editor chunk (~510 kB) only loads on lesson, practice, and playground routes.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: (id) => /node_modules[\/](@codemirror|@lezer|@uiw|codemirror|style-mod|w3c-keyname|crelt)/.test(id) ? 'codemirror' : undefined,
      },
    },
  },
  server: {
    port: 5192,
    proxy: {
      '/api': 'http://localhost:8020',
    },
  },
});
