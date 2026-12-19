import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Emits sw.js with the list of built files to precache and a version derived from their
 * content-hashed names, so a deploy that changes the app installs a new service worker.
 */
function serviceWorker(): Plugin {
  return {
    name: 'cell-runoff-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => /^assets\/.+\.(js|css|woff2|svg|png)$/.test(f))
        .sort()
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      const template = readFileSync(new URL('./sw/sw.js', import.meta.url), 'utf8')
      const source = template
        .replace('__VERSION__', version)
        .replace('[/*__PRECACHE__*/]', JSON.stringify(files.map((f) => `./${f}`)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// Distribute the bundled font licenses with both builds. A single HTML file
// must not reference sidecar manifest and icon files on the recipient's device.
function identityAssets(single: boolean): Plugin {
  return {
    name: 'cell-runoff-identity-assets',
    apply: 'build',
    transformIndexHtml(html) {
      const notices = readFileSync(new URL('./src/identity/fonts/NOTICE.txt', import.meta.url), 'utf8')
      if (single) {
        const icon = readFileSync(new URL('./public/favicon.svg', import.meta.url), 'base64')
        html = html.replace(/<link rel="manifest"[^>]*>/, '')
          .replace(/href="[^"]*favicon[.]svg"/, `href="data:image/svg+xml;base64,${icon}"`)
      }
      return {
        html,
        tags: [{ tag: 'script', attrs: { type: 'text/plain', id: 'font-notices' }, children: notices }],
      }
    },
  }
}

// `vite build --mode single` produces one self-contained HTML file (fonts and scripts inlined)
// for sandboxed viewers and for emailing a copy of the app. It has no service worker.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), identityAssets(mode === 'single'), ...(mode === 'single' ? [viteSingleFile()] : [serviceWorker()])],
  define: mode === 'single' ? { 'import.meta.env.VITE_TARGET': JSON.stringify('embed') } : {},
  build: mode === 'single' ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000 } : {},
  test: {
    environment: 'node',
  },
}))
