import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, '../public'),
    emptyOutDir: true
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3456',
      '/projects': 'http://localhost:3456'
    }
  }
});
