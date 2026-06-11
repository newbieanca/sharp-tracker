import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist-standalone',
    chunkSizeWarningLimit: 9999,
    rollupOptions: {
      output: {
        // Force everything into ONE chunk
        inlineDynamicImports: true,
        manualChunks: undefined,
      }
    }
  }
})
