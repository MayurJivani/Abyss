import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwind()],
  server: { host: true, port: 5190, proxy: { '/socket.io': { target: 'http://localhost:4511', ws: true }, '/auth/club': 'http://localhost:4511' } },
  test: { testTimeout: 30_000, include: ['shared/**/*.test.ts', 'server/**/*.test.ts', 'src/**/*.test.ts'] },
});
