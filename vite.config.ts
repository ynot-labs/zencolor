import { defineConfig } from 'vite';

export default defineConfig({
  // Mandatory for CrazyGames / portable iframe hosting: all asset paths must be relative.
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
