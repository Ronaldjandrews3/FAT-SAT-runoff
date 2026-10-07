import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `vite build --mode single` produces one self-contained HTML file (fonts and scripts inlined)
// for sandboxed viewers and for emailing a copy of the app.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  define: mode === 'single' ? { 'import.meta.env.VITE_TARGET': JSON.stringify('embed') } : {},
  build: mode === 'single' ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000 } : {},
  test: {
    environment: 'node',
  },
}))
