import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Os ícones usados em várias telas viravam dezenas de arquivos minúsculos (um por ícone):
        // juntos num só, a primeira tela baixa um arquivo em vez de ~60.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return 'icons';
        },
      },
    },
  },
})
