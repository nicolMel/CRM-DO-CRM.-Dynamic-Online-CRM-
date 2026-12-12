import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The Help menu links to the manuals at /help/. They are kept once, in docs/deliverables,
// and served from there in development and copied into the build for Firebase Hosting.
const MANUALS = ['EACOMM-CRM-User-Manual.pdf', 'EACOMM-CRM-Admin-Manual.pdf']
const manualPath = name => fileURLToPath(new URL(`./docs/deliverables/${name}`, import.meta.url))

function helpManuals() {
  return {
    name: 'help-manuals',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.match(/^\/help\/([^/?#]+)/)?.[1]
        if (!MANUALS.includes(name)) return next()
        res.setHeader('Content-Type', 'application/pdf')
        res.end(readFileSync(manualPath(name)))
      })
    },
    generateBundle() {
      for (const name of MANUALS) this.emitFile({ type: 'asset', fileName: `help/${name}`, source: readFileSync(manualPath(name)) })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    helpManuals(),
  ],
})
