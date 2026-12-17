import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

await build({
  entryPoints: [path.join(backendRoot, 'api', 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  outfile: path.join(backendRoot, 'api', 'index.mjs'),
  banner: {
    js: '// Bundled ESM Serverless Entrypoint for Vercel Functions',
  },
});

console.log('[build-vercel] Generated backend/api/index.mjs cleanly.');
