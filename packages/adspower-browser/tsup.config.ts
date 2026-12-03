import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/authWorker.ts', 'src/credentialWorker.ts', 'src/core/winHideChildProcess.js', 'src/core/winHideChildProcessLogic.js'],
  format: ['cjs'],
  outDir: 'cli',
  sourcemap: false,
  clean: true,
  // Bundle @adspower/local-api-core from workspace (source); keep runtime deps external
  external: ['dbus-next', 'koffi', 'axios', 'playwright-core', 'zod'],
});
