import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { server: 'src/runtimes/node/server.ts' },
  outDir: 'dist/server',
  format: 'esm',
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  // native / optional deps stay external and are installed in the image
  external: ['@libsql/client'],
});
