import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base './' garantit un fonctionnement immédiat sur GitHub Pages quel que soit
// le nom du dépôt (https://<utilisateur>.github.io/<nom-du-depot>/) ainsi qu'en local.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          leaflet: ['leaflet'],
          pdf: ['jspdf'],
          icons: ['lucide-react']
        }
      }
    }
  }
});
