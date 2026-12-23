// Where the sun (or moon) is for you, now. Low-precision formulas after Meeus, from the previous brandraft.dev.
const rad = Math.PI / 180, e = rad * 23.4397, { sin, cos, tan, atan2, asin } = Math;
const days = t => t / 864e5 - .5 + 2440588 - 2451545, ra = (l, b) => atan2(sin(l) * cos(e) - tan(b) * sin(e), cos(l)), dec = (l, b) => asin(sin(b) * cos(e) + cos(b) * sin(e) * sin(l));
const sunAt = d => { const M = rad * (357.5291 + .98560028 * d), L = M + rad * (1.9148 * sin(M) + .02 * sin(2 * M)) + rad * 102.9372 + Math.PI; return [ra(L, 0), dec(L, 0)]; };
const moonAt = d => { const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d), l = L + rad * 6.289 * sin(M), b = rad * 5.128 * sin(F); return [ra(l, b), dec(l, b)]; };
const TZ = { 'Europe/Berlin': [52.5, 13.4], 'Europe/London': [51.5, -.1], 'Europe/Paris': [48.9, 2.35], 'Europe/Amsterdam': [52.4, 4.9], 'Europe/Madrid': [40.4, -3.7], 'Europe/Rome': [41.9, 12.5], 'Europe/Istanbul': [41, 29], 'Europe/Stockholm': [59.3, 18.1], 'Europe/Warsaw': [52.2, 21], 'Europe/Vienna': [48.2, 16.4], 'Europe/Zurich': [47.4, 8.5], 'America/New_York': [40.7, -74], 'America/Chicago': [41.9, -87.6], 'America/Denver': [39.7, -105], 'America/Los_Angeles': [34.05, -118.2], 'America/Toronto': [43.7, -79.4], 'America/Sao_Paulo': [-23.5, -46.6], 'Asia/Tokyo': [35.7, 139.7], 'Asia/Shanghai': [31.2, 121.5], 'Asia/Singapore': [1.35, 103.8], 'Asia/Kolkata': [19.1, 72.9], 'Asia/Calcutta': [19.1, 72.9], 'Asia/Dubai': [25.2, 55.3], 'Asia/Seoul': [37.6, 127], 'Asia/Karachi': [24.9, 67], 'Africa/Cairo': [30, 31.2], 'Africa/Lagos': [6.5, 3.4], 'Africa/Johannesburg': [-26.2, 28], 'Australia/Sydney': [-33.9, 151.2] };
const [lat, lng] = TZ[Intl.DateTimeFormat().resolvedOptions().timeZone] || [35, -new Date().getTimezoneOffset() / 4];
export function sky(t) {
  const d = days(t), at = ([r, dc]) => { const h = rad * (280.16 + 360.9856235 * d) + rad * lng - r, p = rad * lat; return { az: atan2(sin(h), cos(h) * sin(p) - tan(dc) * cos(p)), alt: asin(sin(p) * sin(dc) + cos(p) * cos(dc) * cos(h)) / rad }; };
  return { sun: at(sunAt(d)), moon: at(moonAt(d)) };
}
