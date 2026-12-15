// Vite builds the React app. In development it also forwards /api requests to the Express server on port 3001,
// so the browser talks to one address (no CORS needed, and the login cookie just works).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3001' },
  },
});
