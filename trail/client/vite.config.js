import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // /api goes to the Fink server (trail/server), which runs Claude Code.
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
});
