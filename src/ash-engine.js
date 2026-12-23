// Ash's result logic, ported from the Swift sources (AshSearch, AshWeb, AshCalc,
// AshCore/Results). Usage history is empty, as on a fresh install. The calculator
// covers arithmetic and physical units; currency and time zones are left out.
(function (root) {
  'use strict';

  // ---------- AshSearch: SearchKey, Query, Matcher, Ranker ----------
  const isAsciiStr = s => /^[\x00-\x7f]*$/.test(s);
  const isLN = ch => /[\p{L}\p{N}]/u.test(ch);
  const fold = ch => ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  function letterMask(bytes) {
    let lo = 0, hi = 0, non = false; // bits 0-25 letters, 26-35 digits; bit 63 → non
    for (const b of bytes) {
      if (b >= 97 && b <= 122) lo |= 1 << (b - 97);
      else if (b >= 48 && b <= 57) { const k = 26 + b - 48; if (k < 31) lo |= 1 << k; else hi |= 1 << (k - 31); }
      else if (b >= 128) non = true;
    }
    return { lo: lo >>> 0, hi: hi >>> 0, non };
  }
  const popcount = n => { let c = 0; while (n) { n &= n - 1; c++; } return c; };

  function searchKey(text) {
    const bytes = [], starts = [];
    if (isAsciiStr(text)) {
      let prev = 0;
      for (let i = 0; i < text.length; i++) {
        const b = text.charCodeAt(i);
        let kind;
        if (b >= 48 && b <= 57) kind = 1; else if (b >= 65 && b <= 90) kind = 2; else if (b >= 97 && b <= 122) kind = 3;
        else { prev = 0; continue; }
        if (prev === 0 || (kind === 1) !== (prev === 1) || (kind === 2 && prev === 3)) starts.push(bytes.length);
        bytes.push(kind === 2 ? b + 32 : b);
        prev = kind;
      }
    } else {
      let prev = null;
      for (const ch of text) {
        if (!isLN(ch)) { prev = null; continue; }
        const isNum = /\p{N}/u.test(ch), prevNum = prev !== null && /\p{N}/u.test(prev);
        const prevLower = prev !== null && /\p{Ll}/u.test(prev), upper = /\p{Lu}/u.test(ch);
        if (prev === null || (prevLower && upper) || prevNum !== isNum) starts.push(bytes.length);
        for (const b of new TextEncoder().encode(fold(ch))) bytes.push(b);
        prev = ch;
      }
    }
    return { s: bytes, starts, set: new Set(starts), mask: letterMask(bytes) };
  }

  function query(text) {
    let bytes = [];
    const breaks = [];
    for (const word of text.split(/[^\p{L}\p{N}]+/u)) {
      if (!word) continue;
      if (bytes.length) breaks.push(bytes.length);
      bytes = bytes.concat(searchKey(word).s);
    }
    return { q: bytes, breaks, mask: letterMask(bytes) };
  }

  const TIER = { typo: 1, subsequence: 2, substring: 3, wordChunks: 4, prefix: 5, exact: 6 };

  const POS = (() => {
    const r = new Array(128).fill(null);
    ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) r[row.charCodeAt(x)] = [x + [-1, .25, .5, 1][y], y];
    });
    return r;
  })();
  function keyDistance(a, b) {
    if (a === b) return 0;
    if (a >= 128 || b >= 128) return 1;
    const p = POS[a], q = POS[b];
    if (!p || !q) return 1;
    const dx = p[0] - q[0], dy = p[1] - q[1];
    return dx * dx + dy * dy <= 1.65 ? .4 : 1;
  }

  function wordChunks(Q, K) {
    const q = Q.q, s = K.s, starts = K.starts;
    let best = null, budget = 256;
    function search(pos, wi, pieces, skipped) {
      if (pieces >= 32) return;
      while (wi < starts.length) {
        const start = starts[wi++];
        if (!(budget > 0)) break;
        budget--;
        const score = 1 / (pieces + 1) - .05 * skipped;
        if (best !== null && score <= best) return;
        if (s[start] === q[pos]) {
          const nb = Q.breaks.find(b => b > pos);
          const limit = nb === undefined ? q.length : nb;
          const end = wi < starts.length ? starts[wi] : s.length;
          let n = 0;
          while (pos + n < limit && start + n < end && s[start + n] === q[pos + n]) n++;
          if (pos + n === q.length) { best = Math.max(0, score); return; }
          while (n > 0 && budget > 0) { search(pos + n, wi, pieces + 1, skipped); n--; }
        }
        skipped++;
      }
    }
    search(0, 0, 0, 0);
    return best;
  }

  function editCost(q, s, base) {
    const n = q.length, L = s.length - base;
    if (L < n - 1) return null;
    const limit = n === 3 ? .6 : 1.05, U = 3;
    let older = [U, U, U], previous = [U, 0, 1];
    for (let i = 1; i <= n; i++) {
      const row = [U, U, U];
      for (let cell = 0; cell < 3; cell++) {
        const j = i + cell - 1;
        if (j === 0) { row[cell] = i; continue; }
        if (j > L) break;
        let cost = previous[cell] + keyDistance(q[i - 1], s[base + j - 1]);
        if (cell < 2) cost = Math.min(cost, previous[cell + 1] + 1);
        if (cell > 0) cost = Math.min(cost, row[cell - 1] + 1);
        if (i > 1 && j > 1 && q[i - 1] === s[base + j - 2] && q[i - 2] === s[base + j - 1]) cost = Math.min(cost, older[cell] + .6);
        row[cell] = cost;
      }
      if (Math.min(...row) > limit && Math.min(...previous) + .6 > limit) return null;
      older = previous; previous = row;
    }
    const best = Math.min(...previous);
    return best <= limit ? best : null;
  }

  function match(Q, K) {
    const q = Q.q, s = K.s;
    if (!q.length || !s.length) return null;
    const first = q[0];
    const non = Q.mask.non || K.mask.non;
    const mlo = (Q.mask.lo & ~K.mask.lo) >>> 0, mhi = (Q.mask.hi & ~K.mask.hi) >>> 0;
    const missing = popcount(mlo) + popcount(mhi);
    if ((non || missing === 0) && q.length <= s.length) {
      let pre = Q.breaks.every(b => K.set.has(b));
      if (pre) for (let i = 0; i < q.length; i++) if (s[i] !== q[i]) { pre = false; break; }
      if (pre) return { tier: q.length === s.length ? TIER.exact : TIER.prefix, quality: q.length / s.length };
      const chunks = wordChunks(Q, K);
      if (chunks !== null) return { tier: TIER.wordChunks, quality: chunks };
      if (q.length >= 2) {
        for (let i = 0; i <= s.length - q.length; i++) {
          if (s[i] !== first) continue;
          let ok = true;
          for (let k = 0; k < q.length; k++) if (s[i + k] !== q[k]) { ok = false; break; }
          if (ok) return { tier: TIER.substring, quality: 1 - i / s.length };
        }
      }
      let best = null;
      for (const start of K.starts) {
        if (s[start] !== first) continue;
        let i = start, adjacent = 0, last = -2, matched = 0;
        for (const b of q) {
          while (i < s.length && s[i] !== b) i++;
          if (i >= s.length) break;
          if (last + 1 === i) adjacent++;
          last = i; i++; matched++;
        }
        if (matched === q.length) best = Math.max(best ?? 0, adjacent / Math.max(1, q.length - 1));
      }
      if (best !== null) return { tier: TIER.subsequence, quality: best };
    }
    if (!(q.length >= 3 && q.length <= 128 && q.length <= s.length + 1 && !non && missing <= (q.length >= 4 ? 2 : 1))) return null;
    let best = null;
    for (const start of K.starts) {
      const c = editCost(q, s, start);
      if (c !== null) best = best === null ? c : Math.min(best, c);
    }
    if (best === null) return null;
    return { tier: TIER.typo, quality: (1.1 - best) * .7 + .3 * Math.min(1, q.length / s.length) };
  }

  // Catalog rows: [name, aliases, searchTerms, isPane]
  function buildIndex(rows) {
    return rows.map(([name, aliases, terms, pane], i) => ({
      i, name, pane: !!pane, len: [...name].length,
      keys: [[searchKey(name), 0], ...aliases.map(a => [searchKey(a), .2]), ...terms.map(t => [searchKey(t), 1.2])]
        .filter(([k]) => k.s.length)
    }));
  }

  function rank(text, index, limit) {
    const Q = query(text);
    if (!Q.q.length || limit <= 0) return [];
    const eff = (m, w) => m.tier - (w >= 1 ? 1.1 : 0);
    const precedes = (a, b) => a.tier !== b.tier ? a.tier > b.tier : a.quality !== b.quality ? a.quality > b.quality : a.item.name < b.item.name;
    const insert = (c, list) => {
      if (list.length === limit && !precedes(c, list[list.length - 1])) return;
      let pos = list.findIndex(x => precedes(c, x));
      if (pos < 0) pos = list.length;
      list.splice(pos, 0, c);
      if (list.length > limit) list.pop();
    };
    const top = [], weak = [];
    let strong = false;
    for (const item of index) {
      let best = null, penalty = 0;
      for (const [K, w] of item.keys) {
        const m = match(Q, K);
        if (!m) continue;
        if (!best) { best = m; penalty = w; continue; }
        const a = [eff(m, w), m.quality * 3 - w], b = [eff(best, penalty), best.quality * 3 - penalty];
        if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) { best = m; penalty = w; }
      }
      if (!best) continue;
      const tier = eff(best, penalty);
      strong = strong || tier >= TIER.prefix;
      const quality = best.quality * 3 - penalty - (item.pane ? .75 : 0) - item.len * .001;
      const c = { item, tier, quality, weakTypo: best.tier === TIER.typo && best.quality < .5 };
      if (c.weakTypo) { if (!strong) insert(c, weak); } else insert(c, top);
    }
    if (!strong) for (const c of weak) insert(c, top);
    return top.map(c => c.item);
  }

  // ---------- AshWeb: URLDetector ----------
  let TLDS = null;
  const tlds = () => TLDS || (TLDS = new Set((root.ASH_TLDS || '').split(' ')));
  const isDigits = s => /^[0-9]*$/.test(s);
  const isLabel = l => l.length > 0 && l.length <= 63 && l[0] !== '-' && l[l.length - 1] !== '-' && /^[\p{L}\p{N}-]+$/u.test(l);
  const isIPv4 = h => { const p = h.split('.'); return p.length === 4 && p.every(x => x.length && x.length <= 3 && isDigits(x) && +x <= 255); };
  const FILE_EXT = new Set(['py', 'md', 'zip', 'mov']);

  function detectURL(raw) {
    const text = raw.trim();
    if (!text || /\s/.test(text)) return null;
    const si = text.indexOf('://');
    const address = si >= 0 ? text.slice(si + 3) : text;
    const am = address.match(/^[^/?#]*/)[0];
    const hostPort = am.split('@').pop();
    let host, tail;
    const ipv6 = hostPort[0] === '[';
    if (ipv6) {
      const end = hostPort.indexOf(']');
      if (end < 0) return null;
      host = hostPort.slice(1, end);
      if (!/^[0-9a-fA-F:.]+$/.test(host) || !host.includes(':')) return null;
      tail = hostPort.slice(end + 1);
    } else {
      host = hostPort.match(/^[^:]*/)[0];
      tail = hostPort.slice(host.length);
    }
    if (!host) return null;
    if (tail) {
      const port = tail.slice(1);
      if (tail[0] !== ':' || port.length > 5 || !isDigits(port) || port === '' || +port > 65535) return null;
    }
    if (si >= 0) {
      if (!['https', 'http'].includes(text.slice(0, si).toLowerCase())) return null;
      return text;
    }
    if (am !== hostPort) return null;
    const lower = host.toLowerCase();
    const localDomain = ['.local', '.localhost', '.internal', '.test'].some(x => lower.endsWith(x)) && host.split('.').every(isLabel);
    const local = ipv6 || lower === 'localhost' || localDomain || isIPv4(host) || (!!tail && isLabel(host) && /\p{L}/u.test(host));
    if (local) return 'http://' + text;
    const labels = lower.split('.');
    if (!(labels.length >= 2 && tlds().has(labels[labels.length - 1]) && labels.every(isLabel))) return null;
    const tld = labels[labels.length - 1];
    if (FILE_EXT.has(tld) && !tail && am.length === text.length && !lower.startsWith('www.')) return null;
    return 'https://' + text;
  }

  // ---------- AshCalc (arithmetic and physical units) ----------
  // Dimension vector: length, mass, time, current, temperature, amount, information
  const D = (...v) => { const d = [0, 0, 0, 0, 0, 0, 0]; v.forEach((x, i) => d[i] = x); return d; };
  const TEMP = D(0, 0, 0, 0, 1), SCALAR = D();
  const dimEq = (a, b) => a.every((x, i) => x === b[i]);
  const U = (symbol, dim, scale = 1, offset = 0) => ({ symbol, dim, scale, offset });
  const BASE = {};
  const def = (names, u) => names.split(' ').forEach(n => BASE[n] = u);
  def('m meter meters metre metres', U('m', D(1)));
  def('mi mile miles', U('mi', D(1), 1609.344));
  def('yd yard yards', U('yd', D(1), .9144));
  def('ft foot feet', U('ft', D(1), .3048));
  def('in inch inches', U('in', D(1), .0254));
  def('nmi nautical_mile', U('nmi', D(1), 1852));
  def('au', U('au', D(1), 149597870700));
  def('ly lightyear', U('ly', D(1), 9460730472580800));
  def('pt point points', U('pt', D(1), .00035277777777777778));
  def('px pixel pixels', U('px', D(1), .00026458333333333333));
  def('m2', U('m2', D(2))); def('km2', U('km2', D(2), 1e6)); def('sqft', U('sqft', D(2), .09290304));
  def('acre acres', U('acre', D(2), 4046.8564224)); def('ha hectare hectares', U('ha', D(2), 1e4));
  def('m3', U('m3', D(3))); def('cm3', U('cm3', D(3), 1e-6));
  def('L l liter litre liters litres', U('L', D(3), 1e-3));
  def('gal gallon gallons', U('gal', D(3), .003785411784));
  def('qt quart quarts', U('qt', D(3), .000946352946));
  def('pint pints', U('pint', D(3), .000473176473));
  def('cup cups', U('cup', D(3), .0002365882365));
  def('floz', U('floz', D(3), .0000295735295625));
  def('tbsp', U('tbsp', D(3), .00001478676478125));
  def('tsp', U('tsp', D(3), .00000492892159375));
  def('g gram grams', U('g', D(0, 1), 1e-3));
  def('t tonne tonnes', U('t', D(0, 1), 1000));
  def('lb lbs LBS Lbs pound pounds', U('lb', D(0, 1), .45359237));
  def('oz ounce ounces', U('oz', D(0, 1), .028349523125));
  def('st stone', U('st', D(0, 1), 6.35029318));
  def('s sec second seconds', U('s', D(0, 0, 1)));
  def('min minute minutes', U('min', D(0, 0, 1), 60));
  def('h hr hour hours', U('h', D(0, 0, 1), 3600));
  def('d day days', U('d', D(0, 0, 1), 86400));
  def('wk week weeks', U('wk', D(0, 0, 1), 604800));
  def('yr year years', U('yr', D(0, 0, 1), 31556925.216));
  def('mph', U('mph', D(1, 0, -1), .44704));
  def('knot knots', U('knot', D(1, 0, -1), .514444444444444444));
  def('km/h kph kmh', U('km/h', D(1, 0, -1), .277777777777777778));
  def('bit b bits', U('bit', D(0, 0, 0, 0, 0, 0, 1)));
  def('B byte bytes', U('B', D(0, 0, 0, 0, 0, 0, 1), 8));
  def('bps', U('bps', D(0, 0, -1, 0, 0, 0, 1)));
  def('J joule joules', U('J', D(2, 1, -2)));
  def('cal', U('cal', D(2, 1, -2), 4.184));
  def('Wh wh', U('Wh', D(2, 1, -2), 3600));
  def('W watt watts', U('W', D(2, 1, -3)));
  def('hp', U('hp', D(2, 1, -3), 745.69987158227022));
  def('N newton newtons', U('N', D(1, 1, -2)));
  def('Pa pa pascal pascals', U('Pa', D(-1, 1, -2)));
  def('bar', U('bar', D(-1, 1, -2), 1e5));
  def('atm', U('atm', D(-1, 1, -2), 101325));
  def('psi', U('psi', D(-1, 1, -2), 6894.757293168));
  def('Hz hz hertz', U('Hz', D(0, 0, -1)));
  def('A amp amps ampere amperes', U('A', D(0, 0, 0, 1)));
  def('V volt volts', U('V', D(2, 1, -3, -1)));
  def('F farad farads', U('F', D(-2, -1, 4, 2)));
  def('C coulomb coulombs', U('C', D(0, 0, 1, 1)));
  def('rad radian radians', U('rad', D()));
  def('° deg degree degrees', U('°', D(), .01745329251994329577));
  const CELSIUS = U('°C', TEMP, 1, 273.15), FAHRENHEIT = U('°F', TEMP, 5 / 9, 459.67), KELVIN = U('K', TEMP);
  BASE.celsius = CELSIUS; BASE.fahrenheit = FAHRENHEIT; BASE.K = KELVIN; BASE.kelvin = KELVIN;
  const PREFIXES = [['da', 1], ['Y', 24], ['Z', 21], ['E', 18], ['P', 15], ['T', 12], ['G', 9], ['M', 6], ['k', 3], ['h', 2], ['d', -1], ['c', -2], ['m', -3], ['u', -6], ['µ', -6], ['μ', -6], ['n', -9], ['p', -12], ['f', -15]];
  const PREFIXABLE = new Set('m g s L bit B bps J cal Wh W N Pa bar Hz A V rad K'.split(' '));
  const BINARY = { K: 1, M: 2, G: 3, T: 4, P: 5 };
  const SPELLED = [['kilo', 'k'], ['mega', 'M'], ['giga', 'G'], ['tera', 'T'], ['milli', 'm'], ['centi', 'c'], ['micro', 'µ'], ['nano', 'n'], ['kibi', 'Ki'], ['mebi', 'Mi'], ['gibi', 'Gi']];

  function prefixed(name) {
    if (name.length > 2 && name[1] === 'i' && BINARY[name[0]]) {
      const b = BASE[name.slice(2)];
      if (b && PREFIXABLE.has(b.symbol)) return U(name.slice(0, 2) + b.symbol, b.dim, Math.pow(2, BINARY[name[0]] * 10) * b.scale);
    }
    for (const [p, e] of PREFIXES) {
      if (!(name.startsWith(p) || (p === 'k' && name.startsWith('K')))) continue;
      const rest = name.slice(p.length);
      const b = BASE[rest] || (rest.length > 1 ? BASE[rest.toLowerCase()] : null);
      if (!b || !PREFIXABLE.has(b.symbol)) continue;
      return U(p + b.symbol, b.dim, b.scale * Math.pow(10, e));
    }
    return null;
  }
  function unitFor(raw, preferred) {
    if (preferred && dimEq(preferred, D(3)) && raw === 'pt') return BASE.pint;
    switch (raw) {
      case '°C': case '°c': case 'c': case 'celsius': return CELSIUS;
      case '°F': case '°f': case 'f': case 'fahrenheit': return FAHRENHEIT;
      case 'K': case 'k': case 'kelvin': return KELVIN;
    }
    if (raw === 'C' && preferred && dimEq(preferred, TEMP)) return CELSIUS;
    if (raw === 'F' && preferred && dimEq(preferred, TEMP)) return FAHRENHEIT;
    const alias = { KG: 'kg', Kg: 'kg', KM: 'km', Km: 'km', kb: 'kB', KB: 'kB', mb: 'MB', gb: 'GB', tb: 'TB', mbps: 'Mbps', MBPS: 'Mbps', gbps: 'Gbps' };
    const name = alias[raw] || raw;
    if (BASE[name]) return BASE[name];
    const p = prefixed(name);
    if (p) return p;
    if (name.length <= 1) return null;
    const folded = name.toLowerCase();
    if (BASE[folded]) return BASE[folded];
    for (const [word, sym] of SPELLED) {
      if (!folded.startsWith(word)) continue;
      const rest = folded.slice(word.length), b = BASE[rest];
      if (rest.length > 1 && b && PREFIXABLE.has(b.symbol)) return prefixed(sym + b.symbol);
    }
    return null;
  }

  function lex(input) {
    const toks = [];
    let i = 0;
    const isD = c => c >= '0' && c <= '9';
    while (i < input.length) {
      const c = input[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '0' && /^0[xXbo][0-9a-fA-F]/.test(input.slice(i))) {
        const m = input.slice(i).match(/^0([xXbo])([0-9a-fA-F]+)/), radix = { x: 16, X: 16, b: 2, o: 8 }[m[1]], v = parseInt(m[2], radix);
        if (isNaN(v)) throw 0;
        toks.push({ t: 'num', v }); i += m[0].length; continue;
      }
      if (isD(c) || c === '.') {
        let j = i, digits = 0, txt = '';
        while (j < input.length && isD(input[j])) { txt += input[j++]; digits++; }
        if (c !== '0' && digits > 0 && digits <= 3) {
          while (j < input.length && (input[j] === ',' || input[j] === ' ')) {
            const g = input.slice(j + 1, j + 4);
            if (g.length === 3 && /^\d{3}$/.test(g) && !isD(input[j + 4] || '')) { txt += g; j += 4; digits += 3; } else break;
          }
        }
        if (input[j] === '.' || (input[j] === ',' && isD(input[j + 1] || ''))) {
          txt += '.'; j++;
          while (j < input.length && isD(input[j])) { txt += input[j++]; digits++; }
        }
        if (!digits) throw 0;
        if ((input[j] === 'e' || input[j] === 'E') && /^[eE][+-]?\d/.test(input.slice(j))) {
          const m = input.slice(j).match(/^[eE][+-]?\d+/)[0]; txt += m; j += m.length;
        }
        toks.push({ t: 'num', v: parseFloat(txt), sep: /\s/.test(input[i - 1] || '') });
        i = j; continue;
      }
      i++;
      const sep = /\s/.test(input[i - 2] || '');
      if ('×·⋅∗＊xX'.includes(c)) { toks.push({ t: 'op', v: '*', sep }); continue; }
      if (c === '−') { toks.push({ t: 'op', v: '-', sep }); continue; }
      if (c === '÷') { toks.push({ t: 'op', v: '/', sep }); continue; }
      if (c === '*' && input[i] === '*') { i++; toks.push({ t: 'op', v: '^', sep }); continue; }
      if (c === '-' && input[i] === '>') { i++; toks.push({ t: 'name', v: 'to', sep }); continue; }
      if ('+-*/%^!(),='.includes(c)) { toks.push({ t: 'op', v: c, sep }); continue; }
      if (c === "'" || c === '′') { toks.push({ t: 'name', v: 'ft', sep }); continue; }
      if (c === '"' || c === '″') { toks.push({ t: 'name', v: 'in', sep }); continue; }
      if (!(/\p{L}/u.test(c) || c === '°')) throw 0;
      let j = i, name = c;
      while (j < input.length && (/\p{L}/u.test(input[j]) || input[j] === '_' || isD(input[j]))) name += input[j++];
      i = j;
      toks.push({ t: 'name', v: name, sep });
    }
    toks.push({ t: 'end' });
    return toks;
  }

  const CONST = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI };
  const FUNCS = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil };

  function evaluate(raw) {
    const text = raw.trim();
    if (!text || text.length > 256) return null;
    if (/\b[12][0-9]{3}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])\b/.test(text)) return null;
    let toks;
    try { toks = lex(text); } catch { return null; }
    let k = 0, calculated = false;
    const peek = (o = 0) => toks[k + o];
    const isOp = (v, o = 0) => peek(o).t === 'op' && peek(o).v === v;
    const fail = () => { throw 0; };

    const toBase = qty => {
      let v = qty.v;
      if (qty.u) { v = (v + qty.u.offset) * qty.u.scale; }
      return v;
    };
    const convert = (qty, target) => {
      const qd = qty.u ? qty.u.dim : SCALAR, td = target ? target.dim : SCALAR;
      if (!dimEq(qd, td)) fail();
      let v = toBase(qty);
      if (target) v = v / target.scale - target.offset;
      return v;
    };
    const attach = (qty) => {
      // A unit name right after a quantity: "5 km", "72f". "in" counts only when no unit name follows.
      while (peek().t === 'name' && qty.u === null) {
        const name = peek().v;
        if (name === 'to') break;
        if (name === 'in' && peek(1).t === 'name' && peek(1).v !== 'to' && peek(1).v !== 'in') break;
        const u = unitFor(name);
        if (!u) break;
        k++;
        qty = { v: qty.v, u, pct: false };
        if (isOp('^') && peek(1).t === 'num') fail();
      }
      return qty;
    };
    function primary() {
      const t = peek();
      if (t.t === 'num') { k++; return attach({ v: t.v, u: null, pct: false }); }
      if (isOp('(')) { k++; const q = expr(0); if (!isOp(')')) fail(); k++; return attach(q); }
      if (isOp('-')) { k++; const q = expr(25); return { v: -q.v, u: q.u, pct: q.pct }; }
      if (isOp('+')) { k++; return expr(25); }
      if (t.t === 'name') {
        if (FUNCS[t.v] && isOp('(', 1)) { k++; k++; const q = expr(0); if (!isOp(')')) fail(); k++;
          if (q.u && !dimEq(q.u.dim, SCALAR)) fail();
          calculated = true; return { v: FUNCS[t.v](q.u ? q.v * q.u.scale : q.v), u: null, pct: false }; }
        if (CONST[t.v] !== undefined) { k++; return attach({ v: CONST[t.v], u: null, pct: false }); }
        const u = unitFor(t.v);
        if (u) { k++; return { v: 1, u, pct: false, bare: true }; }
      }
      fail();
    }
    const BP = { '+': 10, '-': 10, '*': 20, '/': 20, '%': 20, '^': 30 };
    function expr(min) {
      let lhs = primary();
      for (;;) {
        if (isOp('%') && !(peek(1).t === 'num' || isOp('(', 1) || (isOp('-', 1) && peek(2).t === 'num'))) { k++; lhs = { v: lhs.v / 100, u: lhs.u, pct: true }; calculated = true; continue; }
        // Juxtaposed compatible quantities add up: 5 ft 11 in, 5'11".
        if (peek().t === 'num' && lhs.u && !lhs.pct && min <= 10) {
          const save = k, rhs = primary();
          if (rhs.u && dimEq(rhs.u.dim, lhs.u.dim) && !rhs.u.offset) { lhs = apply('+', lhs, rhs); calculated = true; continue; }
          k = save; break;
        }
        if (isOp('!')) { k++; let n = lhs.v; if (n < 0 || n > 170 || n !== Math.floor(n) || lhs.u) fail(); let r = 1; for (let i = 2; i <= n; i++) r *= i; lhs = { v: r, u: null, pct: false }; calculated = true; continue; }
        if (peek().t === 'name' && peek().v === 'of' && lhs.pct) { k++; const rhs = expr(20); lhs = { v: lhs.v * rhs.v, u: rhs.u, pct: false }; calculated = true; continue; }
        // Juxtaposition multiplies: 2(3+4), 2pi.
        if ((isOp('(') || (peek().t === 'name' && CONST[peek().v] !== undefined)) && 20 > min) {
          const rhs = expr(21); lhs = apply('*', lhs, rhs); calculated = true; continue;
        }
        const t = peek();
        if (t.t !== 'op' || BP[t.v] === undefined) break;
        const bp = BP[t.v];
        if (bp < min || (bp === min && t.v !== '^')) break;
        k++;
        const rhs = expr(t.v === '^' ? bp : bp + 1);
        lhs = apply(t.v, lhs, rhs);
        if (!rhs.bare || (t.v !== '*' && t.v !== '/')) calculated = true;
      }
      return lhs;
    }
    function apply(op, a, b) {
      if (op === '+' || op === '-') {
        const other = b.pct ? a.v * b.v : (a.u || b.u ? convert(b, a.u) : b.v);
        if (!a.u && b.u && !b.pct) fail();
        return { v: op === '+' ? a.v + other : a.v - other, u: a.u, pct: false };
      }
      if (op === '%') { if (a.u || b.u || b.v === 0) fail(); return { v: a.v - b.v * Math.trunc(a.v / b.v), u: null, pct: false }; }
      if (op === '^') { if (a.u || b.u) fail(); return { v: Math.pow(a.v, b.v), u: null, pct: false }; }
      if (!b.u) return { v: op === '*' ? a.v * b.v : a.v / b.v, u: a.u, pct: false };
      if (op === '*' && !a.u) return { v: a.v * b.v, u: b.u, pct: false };
      if (a.u.offset || b.u.offset) fail();
      const sign = op === '*' ? 1 : -1;
      const d = a.u.dim.map((x, i) => x + sign * b.u.dim[i]);
      const v = op === '*' ? a.v * b.v : a.v / b.v;
      const scale = op === '*' ? a.u.scale * b.u.scale : a.u.scale / b.u.scale;
      if (dimEq(d, SCALAR)) return { v: v * scale, u: null, pct: false };
      return { v, u: U(a.u.symbol + op + b.u.symbol, d, scale), pct: false };
    }
    try {
      let q = expr(0);
      if (peek().t === 'name' && (peek().v === 'in' || peek().v === 'to')) {
        k++;
        if (peek().t !== 'name') fail();
        const name = peek().v;
        k++;
        if (['hex', 'bin', 'oct', 'dec'].includes(name)) {
          if (q.u || peek().t !== 'end' || !Number.isInteger(q.v) || Math.abs(q.v) > Number.MAX_SAFE_INTEGER) fail();
          const radix = { hex: 16, bin: 2, oct: 8, dec: 10 }[name], pre = { hex: '0x', bin: '0b', oct: '0o', dec: '' }[name];
          return (q.v < 0 ? '-' : '') + pre + Math.abs(q.v).toString(radix);
        }
        let target = unitFor(name, q.u ? q.u.dim : SCALAR);
        if (!target) fail();
        while (isOp('/') && peek(1).t === 'name') {
          const u2 = unitFor(peek(1).v); if (!u2) fail(); k += 2;
          target = U(target.symbol + '/' + u2.symbol, target.dim.map((x, i) => x - u2.dim[i]), target.scale / u2.scale);
        }
        const shortT = (name === 'F' && q.u && q.u.symbol === 'C') || (name === 'C' && q.u && q.u.symbol === 'F');
        if (dimEq(target.dim, TEMP) || (q.u && dimEq(q.u.dim, TEMP)) || shortT) {
          if (q.u && q.u.symbol === 'F') q.u = FAHRENHEIT;
          if (q.u && q.u.symbol === 'C') q.u = CELSIUS;
          if (target.symbol === 'F') target = FAHRENHEIT;
          if (target.symbol === 'C') target = CELSIUS;
        }
        q = { v: convert(q, target), u: target, pct: false };
        calculated = true;
      }
      if (isOp('=')) k++;
      if (peek().t !== 'end' || !calculated) return null;
      return render(q.v, q.u);
    } catch { return null; }
  }

  function cfmtG(x, sig) {
    // C's %.*g
    if (x === 0) return '0';
    const e = Math.floor(Math.log10(Math.abs(x)));
    if (e < -4 || e >= sig) {
      let [m, ex] = x.toExponential(sig - 1).split('e');
      if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
      const n = parseInt(ex, 10);
      return m + 'e' + (n < 0 ? '-' : '+') + String(Math.abs(n)).padStart(2, '0');
    }
    let s = x.toFixed(Math.max(0, sig - 1 - e));
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  function render(x, unit) {
    if (!isFinite(x)) throw 0;
    let number;
    const temp = unit && dimEq(unit.dim, TEMP);
    if (!unit && Number.isInteger(x) && Math.abs(x) <= 1e20) {
      number = Math.abs(x) < 1e21 ? BigInt(Math.round(x)).toString() : String(x);
    } else {
      const sig = unit ? 6 : 10;
      if (x !== 0 && ((Math.abs(x) < 1e-6 && !temp) || Math.abs(x) >= 1e15)) {
        number = cfmtG(x, sig);
      } else {
        const mag = x === 0 ? 0 : Math.floor(Math.log10(Math.abs(x)));
        const places = temp ? 4 : Math.max(0, sig - 1 - mag);
        number = x.toFixed(Math.min(100, places));
        if (number.includes('.')) number = number.replace(/0+$/, '').replace(/\.$/, '');
        if (number === '-0') number = '0';
      }
    }
    if (!number.includes('e')) {
      const sign = number[0] === '-' ? '-' : '';
      const digits = number.slice(sign.length);
      const intPart = digits.split('.')[0];
      if (intPart.length >= 5) {
        let g = '';
        for (let i = 0; i < intPart.length; i++) { if (i > 0 && (intPart.length - i) % 3 === 0) g += ','; g += intPart[i]; }
        number = sign + g + digits.slice(intPart.length);
      }
    }
    return unit ? number + ' ' + unit.symbol : number;
  }

  // ---------- AshCore: Results.make ----------
  const MAX_ROWS = 8;
  let INDEX = null;
  function results(text) {
    INDEX = INDEX || buildIndex(root.ASH_CATALOG || []);
    const trimmed = text.trim();
    if (!trimmed) return [];
    const rows = [];
    const answer = evaluate(trimmed);
    if (answer !== null) rows.push({ kind: 'calc', title: answer });
    const website = detectURL(trimmed);
    const slots = MAX_ROWS - rows.length - (website ? 1 : 0) - 1;
    const apps = rank(trimmed, INDEX, slots);
    const qc = query(trimmed).q.join(',');
    const exact = apps.length > 0 && query(apps[0].name).q.join(',') === qc;
    const web = website && { kind: 'web', title: website.replace(/^https:\/\//, ''), url: website };
    if (web && !exact) rows.push(web);
    for (const a of apps) rows.push({ kind: a.pane ? 'pane' : 'app', title: a.name, icon: a.i });
    if (web && exact) rows.push(web);
    rows.push({ kind: 'search', title: `Search Google for “${trimmed}”`, query: trimmed });
    return rows;
  }

  root.AshEngine = { results, evaluate, detectURL, rank: (t, l = 7) => rank(t, INDEX || (INDEX = buildIndex(root.ASH_CATALOG || [])), l) };
})(typeof window !== 'undefined' ? window : globalThis);
