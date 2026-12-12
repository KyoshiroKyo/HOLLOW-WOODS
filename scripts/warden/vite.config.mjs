import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  root: fileURLToPath(new URL('./preview/',import.meta.url)),
  base:'./',
  publicDir:false,
  build:{ emptyOutDir:false,chunkSizeWarningLimit:1800 },
});
