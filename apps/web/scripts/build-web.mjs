import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(webRoot, 'build');
const distDir = path.join(webRoot, 'dist');
const publicDir = path.join(webRoot, 'public');

fs.mkdirSync(buildDir, { recursive: true });
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 1. Compile dynamic SSR/ISR Edge server (build/web-server.js)
await build({
  absWorkingDir: webRoot,
  entryPoints: ['src/server.ts'],
  outfile: 'build/web-server.js',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  external: ['express', 'compression', 'dotenv'],
  sourcemap: true,
  logLevel: 'info',
  banner: {
    js: "process.env.NODE_ENV ||= 'production';",
  },
});

// 2. Compile temporary template generator & emit static SSG export (dist/) for CDN / Cloudflare Pages / Vercel
const ssgTmpFile = path.join(buildDir, '_ssg-templates.mjs');
await build({
  absWorkingDir: webRoot,
  entryPoints: ['src/templates/public-pages.ts'],
  outfile: ssgTmpFile,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  logLevel: 'silent',
});

const templates = await import(`file://${ssgTmpFile.replace(/\\/g, '/')}`);
const publicWebUrl = (process.env.PUBLIC_WEB_URL || 'https://kore.dev').replace(/\/+$/, '');
const adminConsoleUrl = (process.env.ADMIN_URL || 'https://admin.kore.dev').replace(/\/+$/, '');
const aiPolicy = process.env.AI_CRAWLERS_POLICY === 'block' ? 'block' : 'allow';

// Copy static brand & icon assets first
if (fs.existsSync(publicDir)) {
  for (const entry of fs.readdirSync(publicDir)) {
    fs.copyFileSync(path.join(publicDir, entry), path.join(distDir, entry));
  }
}

// Write pre-rendered SSG HTML, robots.txt, sitemap.xml, llms.txt, llms-full.txt
fs.writeFileSync(
  path.join(distDir, 'index.html'),
  templates.renderPublicLandingHtml({ locale: 'pt-BR', publicWebUrl, adminConsoleUrl }),
  'utf8'
);
fs.mkdirSync(path.join(distDir, 'es'), { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'es', 'index.html'),
  templates.renderPublicLandingHtml({ locale: 'es', publicWebUrl, adminConsoleUrl }),
  'utf8'
);
fs.mkdirSync(path.join(distDir, 'en'), { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'en', 'index.html'),
  templates.renderPublicLandingHtml({ locale: 'en', publicWebUrl, adminConsoleUrl }),
  'utf8'
);
fs.mkdirSync(path.join(distDir, 'docs'), { recursive: true });
fs.writeFileSync(
  path.join(distDir, 'docs', 'index.html'),
  templates.renderPublicDocsHtml(publicWebUrl, adminConsoleUrl),
  'utf8'
);
fs.writeFileSync(
  path.join(distDir, '404.html'),
  templates.renderPublicNotFoundHtml('/404'),
  'utf8'
);
fs.writeFileSync(
  path.join(distDir, 'robots.txt'),
  templates.renderPublicRobotsTxt(publicWebUrl, aiPolicy),
  'utf8'
);
fs.writeFileSync(
  path.join(distDir, 'sitemap.xml'),
  templates.renderPublicSitemapXml(publicWebUrl),
  'utf8'
);
fs.writeFileSync(
  path.join(distDir, 'llms.txt'),
  templates.renderPublicLlmsTxt(publicWebUrl),
  'utf8'
);
fs.writeFileSync(
  path.join(distDir, 'llms-full.txt'),
  templates.renderPublicLlmsFullTxt(publicWebUrl),
  'utf8'
);

fs.rmSync(ssgTmpFile, { force: true });
console.log('[ssg] Static public site exported to apps/web/dist/ (index.html, /es, /en, /docs, 404.html, robots.txt, sitemap.xml, llms.txt, llms-full.txt)');
