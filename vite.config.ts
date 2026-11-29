/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Caminhos relativos: funciona em qualquer endereço do GitHub Pages (usuario.github.io/repositorio/).
  base: './',
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
  },
})
