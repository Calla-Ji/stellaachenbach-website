import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// https://vite.dev/config/
export default defineConfig({
  // Only the admin bundle imports @ardrive/turbo-sdk/web (for Arweave
  // archiving) — it expects a handful of Node built-ins that don't exist in
  // the browser. This only polyfills what's actually imported, so the
  // public site's bundle is unaffected.
  plugins: [
    react(),
    tailwindcss(),
    nodePolyfills({
      include: ['crypto', 'stream', 'buffer', 'process'],
      globals: { Buffer: true, global: true, process: true },
    }),
  ],
  define: {
    global: 'globalThis',
  },
})
