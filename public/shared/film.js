// film.js: a scroll-scrubbed camera over a live rebuild of an app.
// Every frame is a pure function of one clock, t in 0..100, so the film plays the same forwards and backwards.
// ?t=<n> renders one fixed frame (for checking); reduced motion shows the last frame.
// ?embed: just the stage, for a frame on another page. A scrubbed film takes its clock from postMessage({ film: t }); a playing film starts and stops on postMessage({ play }). ?zoom=<k> moves the camera in.
(function () {
  const Q = new URLSearchParams(location.search), EMBED = Q.has('embed'), ZOOM = +Q.get('zoom') || 1;
  if (EMBED) {
    document.documentElement.classList.add('embed');
    const st = document.createElement('style');
    st.textContent = '.embed .top, .embed .end, .embed footer, .embed .chrome { display: none !important; } .embed .track { height: 100vh !important; } .embed body { overflow: hidden; }';
    document.head.appendChild(st);
    // ?bg=<hex>: the host page's own background.
    const bg = Q.get('bg'); if (/^[0-9a-f]{3,8}$/i.test(bg || '')) document.documentElement.style.setProperty('--bg', '#' + bg);
  }
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // in-out cubic
  const out = u => 1 - Math.pow(1 - u, 3);
  const seg = (t, a, b) => clamp((t - a) / (b - a));                              // 0..1 across [a, b]
  const span = (t, a, b, c, d) => ease(seg(t, a, b)) * (1 - ease(seg(t, c, d)));  // rise over [a, b], fall over [c, d]

  // Keys: [[t, () => ({...})], ...]. Values ease between neighbouring keys; a missing value counts as 0.
  function keys(K, t) {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const [ta, fa] = K[i], [tb, fb] = K[i + 1], a = fa(), b = fb(), u = ease(seg(t, ta, tb));
    const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerp(a[k] ?? 0, b[k] ?? 0, u); return o;
  }
  // Colour keys: [[t, [r, g, b]], ...].
  function colour(K, t) {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const u = ease(seg(t, K[i][0], K[i + 1][0])); return `rgb(${K[i][1].map((c, k) => Math.round(lerp(c, K[i + 1][1][k], u)))})`;
  }

  // Write a style only when it changes.
  const memo = new WeakMap();
  const set = (el, prop, v) => { let m = memo.get(el); if (!m) memo.set(el, m = {}); if (m[prop] !== v) { m[prop] = v; el.style[prop] = v; } };
  const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };

  // Bring a rebuilt screen into this page, its stylesheet scoped to `.app`, so the camera can reach every layer.
  async function inline(url) {
    const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
    const css = doc.querySelector('style').textContent
      .replace(/:root/g, '.app').replace(/(^|[\s,}])html(?=[\s,{])/g, '$1.app').replace(/(^|[\s,}])body(?=[\s,{.])/g, '$1.app');
    const st = document.createElement('style'); st.textContent = css; document.head.insertBefore(st, document.getElementById('film-css'));
    doc.scopedCSS = css;
    return doc;
  }

  // The camera: look at (fx, fy, fz) in the subject's own points, zoomed by s, turned by rx/ry/rz.
  const look = (world, cx, cy, c, s) => { s *= ZOOM; set(world, 'transform',
    `translate3d(${cx}px, ${cy}px, 0) rotateX(${c.rx || 0}deg) rotateY(${c.ry || 0}deg) rotateZ(${c.rz || 0}deg) scale3d(${s}, ${s}, ${s}) translate3d(${-c.fx}px, ${-c.fy}px, ${-(c.fz || 0)}px)`); };
  const aim = (world, vw, vh, c, s) => look(world, vw / 2, vh / 2, c, s);
  // The part of the stage the page's own controls (.chrome) leave clear: its centre, height and edges.
  function frame(stage) {
    const vw = stage.clientWidth, vh = stage.clientHeight; let a = 0, b = vh;
    for (const el of document.querySelectorAll('.chrome')) { if (!el.getClientRects().length) continue;
      const r = el.getBoundingClientRect(); if (r.top + r.bottom < vh) a = Math.max(a, r.bottom); else b = Math.min(b, r.top); }
    return { vw, vh, cx: vw / 2, cy: (a + b) / 2, ah: b - a, top: a, bottom: b };
  }

  // A finger: grows in, presses, lifts, over d either side. taps: [{ t, x, y, el, hold }], x/y may be functions of t (a drag).
  function touches(taps, t, d = 1.6) {
    for (const tp of taps) {
      const len = tp.hold || 0, u = t < tp.t ? (t - tp.t) / d : t > tp.t + len ? (t - tp.t - len) / d : 0;
      if (u < -1 || u > 1) { if (tp.on) { set(tp.el, 'opacity', '0'); tp.on = false; } continue; }
      tp.on = true;
      const k = u < 0 ? out(u + 1) : 1 - u, x = typeof tp.x === 'function' ? tp.x(t) : tp.x, y = typeof tp.y === 'function' ? tp.y(t) : tp.y;
      set(tp.el, 'left', x + 'px'); set(tp.el, 'top', y + 'px');
      set(tp.el, 'opacity', String(k)); set(tp.el, 'transform', `scale(${u < 0 ? 1.4 - .4 * out(u + 1) : .86 + .3 * Math.max(0, u)})`);
    }
  }

  // A lens: blur at two opposite edges of the frame, sharp through the middle. dir: 'v' or 'h'.
  function lens(dof, dir, amount) {
    const m = dir === 'h' ? 'linear-gradient(to right, #000 0%, transparent 30%, transparent 70%, #000 100%)'
      : 'linear-gradient(to bottom, #000 0%, transparent 34%, transparent 62%, #000 100%)';
    if (amount > 0) { set(dof, 'webkitMaskImage', m); set(dof, 'maskImage', m); }
    set(dof, 'opacity', String(amount));
  }

  // Scroll drives the clock, with a little weight so it glides. The loop sleeps when the film is still.
  function run({ track, stage, render, resize }) {
    let last = null;
    const draw = t => { if (t === last) return; last = t; render(t); };
    window.filmRender = t => { last = null; draw(t); };
    addEventListener('resize', () => { resize && resize(); const t = last ?? 0; last = null; draw(t); });
    if (EMBED) {
      draw(+Q.get('t') || 0);
      addEventListener('message', e => { if (e.data && typeof e.data.film === 'number') draw(e.data.film); });
      parent.postMessage({ filmReady: true }, '*');
      return;
    }
    if (Q.has('t')) { draw(+Q.get('t')); return; }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(100); return; }
    let target = 0, shown = 0, prev = 0, ticking = false;
    const read = () => { const r = track.getBoundingClientRect(), len = track.offsetHeight - stage.clientHeight; target = clamp(-r.top / len) * 100; };
    const tick = now => {
      const dt = Math.min(64, now - prev); prev = now;
      shown += (target - shown) * (1 - Math.exp(-dt / 110));
      if (Math.abs(target - shown) < .005) shown = target;
      draw(Math.round(shown * 1000) / 1000);
      if (shown !== target) requestAnimationFrame(tick); else ticking = false;
    };
    const wake = () => { read(); if (!ticking && target !== shown) { ticking = true; prev = performance.now(); requestAnimationFrame(tick); } };
    read(); shown = target; draw(shown);
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
  }

  // Time drives the clock instead: t in seconds, looping over length. ?t=<s> holds one frame; ?at=<s> starts there.
  // Stops when the tab is hidden; reduced motion holds a still until asked to play. button: play/pause, with a ring for the loop.
  function play({ stage, render, resize, length, still = 0, button }) {
    let last = null;
    const draw = t => { if (t === last) return; last = t; render(t); };
    window.filmRender = t => { last = null; draw(t); };
    addEventListener('resize', () => { resize && resize(); const t = last ?? 0; last = null; draw(t); });
    if (Q.has('t')) { draw(+Q.get('t')); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = Q.has('at') ? +Q.get('at') : calm ? still : 0, want = !EMBED && !calm, seen = !document.hidden, on = false, prev = 0, raf = 0;
    const ring = button && button.querySelector('.ring'), C = ring ? 2 * Math.PI * ring.r.baseVal.value : 0;
    if (ring) ring.style.strokeDasharray = C;
    const show = () => {
      if (ring) set(ring, 'strokeDashoffset', String(C * (1 - t / length)));
      if (button) { button.classList.toggle('paused', !want); button.setAttribute('aria-label', want ? 'Pause' : 'Play'); }
    };
    const tick = now => { t = (t + Math.min(100, now - prev) / 1000) % length; prev = now; draw(Math.round(t * 1000) / 1000); show(); raf = requestAnimationFrame(tick); };
    const update = () => { const go = want && seen; if (go !== on) { on = go; if (on) { prev = performance.now(); raf = requestAnimationFrame(tick); } else cancelAnimationFrame(raf); } show(); };
    draw(t);
    document.addEventListener('visibilitychange', () => { seen = !document.hidden; update(); });
    if (button) button.addEventListener('click', () => { want = !want; update(); });
    if (EMBED) { addEventListener('message', e => { if (e.data && typeof e.data.play === 'boolean') { want = e.data.play; update(); } }); parent.postMessage({ filmReady: true }, '*'); }
    update();
  }

  window.Film = { clamp, lerp, ease, out, seg, span, keys, colour, set, text, inline, look, aim, frame, touches, lens, run, play };
})();
