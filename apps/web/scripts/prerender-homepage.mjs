import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(webRoot, 'dist');
const serverBundleDir = await mkdtemp(path.join(webRoot, '.prerender-'));

try {
  await build({
    root: webRoot,
    mode: 'production',
    publicDir: false,
    build: {
      ssr: 'src/prerender-homepage.tsx',
      outDir: serverBundleDir,
      rollupOptions: { output: { entryFileNames: 'homepage.mjs' } },
    },
  });
  const { renderHomepage } = await import(pathToFileURL(path.join(serverBundleDir, 'homepage.mjs')).href);
  const markup = renderHomepage();
  if (!markup.includes('<h1') || !markup.includes('href="/home-poker-league/"')) {
    throw new Error('Homepage prerender is missing marketing content or crawlable links.');
  }

  // Keep the normal SPA shell separate so app.thepokerplanner.com, login,
  // authenticated dashboards and invite links retain their existing behavior.
  const shell = await readFile(path.join(dist, 'index.html'), 'utf8');
  const marker = '<div id="root"></div>';
  if (!shell.includes(marker)) throw new Error('Homepage prerender: Vite root marker not found.');
  await writeFile(path.join(dist, '.homepage.html'), shell.replace(marker, () => `<div id="root">${markup}</div>`));
  console.log('Prerendered public homepage.');
} finally {
  await rm(serverBundleDir, { recursive: true, force: true });
}
