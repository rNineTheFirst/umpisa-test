import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, type Plugin } from 'vite'
import { moodBootScript } from '@rnine/ninesync/pages'

// ninesync's mood boot script, first in <head>, so the first paint already has
// the viewer's saved theme (Light, Dark or Auto) instead of flashing.
const moodBoot = (): Plugin => ({
  name: 'ninesync-mood-boot',
  transformIndexHtml: () => [{ tag: 'script', children: moodBootScript(), injectTo: 'head-prepend' }],
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    moodBoot(),
  ],
  server: {
    port: 3000,
    // compose.dev.yaml sets VITE_WATCH_POLLING: file events from a mounted
    // Windows/macOS folder don't reach the container, so Vite polls instead.
    watch: process.env.VITE_WATCH_POLLING === 'true' ? { usePolling: true, interval: 300 } : undefined,
  },
})
