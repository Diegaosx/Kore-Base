import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(apiRoot, 'build');
fs.mkdirSync(outDir, { recursive: true });

await build({
  absWorkingDir: apiRoot,
  entryPoints: ['src/server.ts'],
  outfile: 'build/server.js',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  // Inline @kore-base/shared TypeScript workspace while keeping Node runtime packages external
  external: ['express', 'compression', 'dotenv', '@google/genai', 'qrcode', 'pg', 'ioredis', 'bullmq'],
  sourcemap: true,
  logLevel: 'info',
  banner: {
    js: "process.env.NODE_ENV ||= 'production';",
  },
});
