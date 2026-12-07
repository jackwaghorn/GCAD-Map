import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss()],
  devtools: {
    apply: 'serve',
  },
  build: mode === 'site' ? { outDir: 'dist-site' } : {
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/main.js',
      output: {
        format: 'iife',
        entryFileNames: 'nm-globe.js',
        assetFileNames: 'nm-globe.[ext]',
      },
    },
  },
}))
