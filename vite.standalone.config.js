import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'public',
    emptyOutDir: false,
    lib: {
      entry: 'src/main.jsx',
      name: 'FocusFlow',
      formats: ['iife'],
      fileName: () => 'focusflow.js',
      cssFileName: 'focusflow',
    },
  },
})
