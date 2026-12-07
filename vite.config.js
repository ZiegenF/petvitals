import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://ziegenf.github.io/petvitals/
export default defineConfig({
  base: '/petvitals/',
  plugins: [react()],
});
