import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 6000, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
  optimizeDeps: { include: ['three', 'jolt-physics/wasm-compat', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'] },
  server: { host: '127.0.0.1', port: 5173, hmr: false },
});
