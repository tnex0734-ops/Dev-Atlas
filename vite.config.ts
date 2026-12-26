import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import { localDevApiPlugin } from './server/localDevApiPlugin';
import { codegraphBuildSnapshotPlugin } from './server/codegraphBuildPlugin';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localDevApiPlugin(), codegraphBuildSnapshotPlugin()],
  build: {
    target: 'esnext',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-charts': ['recharts'],
          'vendor-icons': ['lucide-react'],
          'vendor-firebase': ['firebase/app', 'firebase/firestore', 'firebase/auth'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    testTimeout: 15000,
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
  },
});
