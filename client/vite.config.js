import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In dev, the browser talks only to Vite; /api is forwarded to Express.
    // Same origin as production (via Nginx), so no CORS is needed anywhere.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
