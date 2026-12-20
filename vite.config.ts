import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// base './' -> läuft unter https://markuzzi.github.io/learn-piano/ und lokal.
// target: ältere Chromium-Versionen (Silk auf älteren Fire-Tablets).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'https' ? [basicSsl()] : [],
  build: { target: ['es2019', 'chrome79'], chunkSizeWarningLimit: 2000 },
  server: { host: mode === 'https' },
}));
