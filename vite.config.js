import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Tailwind CSS v4 (configured inside src/index.css with @theme).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5176, host: true },
  preview: { port: 4176, host: true },
});
