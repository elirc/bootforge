import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // The editor chunk (~510 kB) only loads on lesson, practice, and playground routes.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // React must be matched first: otherwise Rollup can hoist it into the editor chunk,
        // making every page preload CodeMirror.
        manualChunks: (id) => {
          if (/node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return 'vendor';
          if (/node_modules[\\/](@codemirror|@lezer|@uiw|codemirror|style-mod|w3c-keyname|crelt)/.test(id)) return 'codemirror';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5192,
    proxy: {
      // 127.0.0.1, not localhost: the server binds IPv4 loopback and Windows resolves localhost to ::1 first.
      // The proxy keeps the browser's Host header (localhost:5192), which the server's Host check accepts.
      '/api': process.env.BOOTFORGE_API ?? 'http://127.0.0.1:8020',
    },
  },
});
