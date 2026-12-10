import { build } from 'esbuild';
import fs from 'node:fs';

fs.mkdirSync('build', { recursive: true });

await build({
  entryPoints: ['server.ts'],
  outfile: 'build/server.js',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  sourcemap: true,
  logLevel: 'info',
  banner: {
    js: "process.env.NODE_ENV ||= 'production';",
  },
});
