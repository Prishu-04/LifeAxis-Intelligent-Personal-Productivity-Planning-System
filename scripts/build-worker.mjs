import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const build = readFileSync('.next/BUILD_ID','utf8').trim();
const assets = readdirSync('.next/static',{ recursive:true })
  .filter(path => /\.(js|css|woff2)$/.test(path))
  .map(path => `/_next/static/${path.replaceAll('\\','/')}`);
const pages = ['/today','/inbox','/settings','/tasks','/calendar','/focus','/planning','/study','/university','/goals','/research','/projects','/career','/onboarding'];
// Vercel's Next.js build integration can emit route data without the local
// server/app/*.html files. The service worker precache remains URL based, so
// validate the generated files only for builds where Next writes that layout.
if (!process.env.VERCEL) {
  for (const page of pages) readFileSync(`.next/server/app${page}.html`);
}
const files = [...pages, ...assets, '/manifest.webmanifest','/lifeaxis-192.png','/lifeaxis-512.png'];
const source = readFileSync('src/lib/worker.js','utf8');
writeFileSync('public/sw.js',`const cacheName=${JSON.stringify(`lifeaxis-shell-${build}`)};\nconst files=${JSON.stringify(files)};\n${source}`);
