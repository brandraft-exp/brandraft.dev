// loopsters.brandraft.dev/hottest.json: the Lobsters front page, cut down to what the sheet prints.
// lobste.rs is asked at most every ten minutes per location; a stale copy is served at once and renewed behind it.
const SOURCE = 'https://lobste.rs/hottest.json', FRESH = 600e3;
const reply = (body, at) => new Response(body, { headers: { 'content-type': 'application/json', 'x-at': String(at), 'cache-control': 'public, max-age=86400' } });
async function pull(key) {
  const r = await fetch(SOURCE, { headers: { 'user-agent': 'feed-reader/1.0' }, signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error('lobste.rs ' + r.status);
  const list = (await r.json()).slice(0, 24).map(s => [s.short_id, s.title, s.url, s.score, s.comment_count]), out = reply(JSON.stringify(list), Date.now());
  await caches.default.put(key, out.clone()); return out;
}
const out = r => { const h = new Headers(r.headers); h.set('cache-control', 'public, max-age=300, stale-while-revalidate=86400'); return new Response(r.body, { status: r.status, headers: h }); };
export default { async fetch(req, env, ctx) {
  const url = new URL(req.url); if (url.pathname !== '/hottest.json') return env.ASSETS.fetch(req);
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  const key = new Request(url.origin + '/hottest.json'), hit = await caches.default.match(key);
  if (hit) { if (Date.now() - hit.headers.get('x-at') > FRESH) ctx.waitUntil(pull(key).catch(() => {})); return out(hit); }
  try { return out(await pull(key)); } catch { return new Response('[]', { status: 502, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); }
} };
