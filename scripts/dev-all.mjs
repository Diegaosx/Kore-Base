import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const services = [
  { name: 'api  :3001', args: ['run', 'dev', '-w', '@kore-base/api'] },
  { name: 'admin:3000', args: ['run', 'dev', '-w', '@kore-base/admin'] },
  { name: 'web  :4000', args: ['run', 'dev', '-w', '@kore-base/web'] },
];

const children = services.map((svc) => {
  const child = spawn(npmCmd, svc.args, {
    cwd: rootDir,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWin,
  });

  const prefixLine = (stream, chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.trim().length > 0) {
        stream.write(`[${svc.name}] ${line}\n`);
      }
    }
  };

  child.stdout.on('data', (chunk) => prefixLine(process.stdout, chunk));
  child.stderr.on('data', (chunk) => prefixLine(process.stderr, chunk));
  return child;
});

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(0), 300).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
