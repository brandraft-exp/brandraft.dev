// Builds one folder per site into dist/: HTML with its CSS inlined, and everything else under a/ with a hash in its name.
// node build.mjs            for the real domains
// node build.mjs --preview  one tree, preview, with relative links and window.dbg
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile, cp } from 'node:fs/promises';
const PREVIEW = process.argv.includes('--preview'), PROJECTS = ['baker', 'loopsters', 'ash'], GAMES = ['vanquished', 'princess'];
const at = k => PREVIEW ? (k === 'home' ? 'preview' : 'preview/' + k) : 'dist/' + k;
const site = k => k === 'home' ? 'https://brandraft.dev/' : `https://${k === 'princess' ? 'rtp' : k}.brandraft.dev/`;
const link = (from, to) => !PREVIEW || GAMES.includes(to) ? site(to) : to === 'home' ? '../' : to + '/';
const files = {}; for (const d of ['static/fonts', 'static/img', 'static']) for (const f of await readdir(d)) if (/\.(woff2|png|svg)$/.test(f)) files[f] = await readFile(`${d}/${f}`);
const css = (await readFile('src/page.css', 'utf8')).replace(/\/\*.*?\*\//gs, '').replace(/\s*\n\s*/g, '');
const bundle = async (k, define) => Buffer.from((await build({ entryPoints: [`src/${k}.js`], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, define, dropLabels: PREVIEW ? [] : ['DEV'], legalComments: 'none' })).outputFiles[0].contents);

if (PREVIEW) await rm('preview', { recursive: true, force: true }); else await rm('dist', { recursive: true, force: true });
const warm = {};
for (const k of [...PROJECTS, 'home']) {                                     // home last: it knows the others' file names
  const dir = at(k), used = []; await mkdir(dir + '/a', { recursive: true });
  const js = await bundle(k, k === 'home' ? { PREFETCH: JSON.stringify(warm) } : {});
  const put = async name => { const body = name === k + '.js' ? js : files[name]; if (!body) throw new Error('no such file: ' + name); const out = name.replace(/\.(\w+)$/, `.${createHash('sha256').update(body).digest('hex').slice(0, 10)}.$1`); await writeFile(`${dir}/a/${out}`, body); return 'a/' + out; };
  let html = await readFile(`src/${k}.html`, 'utf8');
  html = html.replace('%%CSS%%', `<style>${css}</style>`).replace('%%RULES%%', PREVIEW ? '' : `<script type="speculationrules">${JSON.stringify({ prefetch: [{ urls: PROJECTS.map(site), eagerness: 'moderate' }] })}</script>`)
    .replace(/%%(HOME|BAKER|LOOPSTERS|ASH|VANQUISHED|PRINCESS)%%/g, (_, to) => link(k, to.toLowerCase()));
  for (const m of new Set([...html.matchAll(/%%([\w.-]+)%%/g)].map(m => m[1]))) { const u = await put(m); html = html.replaceAll(`%%${m}%%`, u); if (/\.(js|woff2)$/.test(m)) used.push(u); }
  await writeFile(dir + '/index.html', html); warm[k] = used.map(u => (PREVIEW ? k + '/' : site(k)) + u);
  if (PREVIEW) continue;
  await cp('static/404.html', dir + '/404.html'); await writeFile(dir + '/favicon.svg', files['favicon.svg']); await mkdir(dir + '/assets/fonts', { recursive: true }); await writeFile(dir + '/assets/fonts/Inter.woff2', files['Inter.woff2']);
  for (const f of await readdir('static/fonts')) if (f.endsWith('.txt')) await cp('static/fonts/' + f, `${dir}/a/${f}`);
  if (k === 'home') await cp('static/_redirects', dir + '/_redirects');
  // Hashed names never change, so keep them for good; the home page may read the projects' files ahead of time.
  await writeFile(dir + '/_headers', '/a/*\n  Cache-Control: public, max-age=31536000, immutable\n  Access-Control-Allow-Origin: *\n/*\n  X-Content-Type-Options: nosniff\n');
}
