import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');
const outDir = path.join(repoRoot, 'api');
const outFile = path.join(outDir, 'index.mjs');

fs.mkdirSync(outDir, { recursive: true });

const rootPrismaClient = path.join(repoRoot, 'node_modules', '.prisma', 'client');
const backendPrismaClient = path.join(backendRoot, 'node_modules', '.prisma', 'client');
if (!fs.existsSync(rootPrismaClient) && fs.existsSync(backendPrismaClient)) {
  fs.cpSync(path.join(backendRoot, 'node_modules', '.prisma'), path.join(repoRoot, 'node_modules', '.prisma'), {
    recursive: true,
  });
}

await build({
  entryPoints: [path.join(backendRoot, 'api', 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  outfile: outFile,
  banner: {
    js: '// Bundled ESM Serverless Entrypoint for Vercel Functions',
  },
});

console.log('[build-vercel] Generated api/index.mjs cleanly.');
