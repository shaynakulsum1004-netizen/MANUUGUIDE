// Walking / driving directions. Tries free OSM-based routers, falls back to a straight-line estimate.
const PROVIDERS = {
  foot: ['https://routing.openstreetmap.de/routed-foot/route/v1/foot'],
  car: ['https://routing.openstreetmap.de/routed-car/route/v1/driving', 'https://router.project-osrm.org/route/v1/driving']
};
const cache = new Map(); // key -> { t, v }
const TTL = 10 * 60 * 1000;

const rad = d => d * Math.PI / 180;
function haversine(a, b) {
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
function instruction(s) {
  const m = s.maneuver || {}, name = s.name ? ' onto ' + s.name : '';
  const dir = m.modifier ? m.modifier.replace('slight ', 'slightly ') : '';
  switch (m.type) {
    case 'depart': return 'Start' + (s.name ? ' on ' + s.name : '') + (dir ? ', head ' + dir : '');
    case 'arrive': return 'Arrive at your destination' + (dir ? ' on the ' + dir : '');
    case 'roundabout': case 'rotary': return 'Take the roundabout' + name;
    case 'continue': case 'new name': return 'Continue' + (s.name ? ' on ' + s.name : ' straight');
    case 'end of road': return 'At the end of the road turn ' + dir + name;
    default: return dir === 'straight' ? 'Continue straight' + name : dir ? 'Turn ' + dir + name : 'Continue' + name;
  }
}
async function fromProvider(base, from, to) {
  const url = `${base}/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`;
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { 'User-Agent': 'manuu-uniguide/2.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const rt = j.routes && j.routes[0];
  if (j.code !== 'Ok' || !rt) throw new Error('no route');
  return {
    distance: rt.distance, duration: rt.duration,
    coords: rt.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    steps: (rt.legs || []).flatMap(l => l.steps || []).map(s => ({ text: instruction(s), distance: s.distance, loc: s.maneuver && s.maneuver.location ? [s.maneuver.location[1], s.maneuver.location[0]] : null }))
  };
}
function straightLine(from, to, mode) {
  const d = haversine(from, to) * 1.25; // rough detour factor
  const speed = mode === 'car' ? 8.3 : 1.3; // m/s
  return { distance: d, duration: d / speed, coords: [from, to], steps: [{ text: 'Head towards the destination (straight-line estimate)', distance: d, loc: from }, { text: 'Arrive at your destination', distance: 0, loc: to }], fallback: true };
}
async function route(from, to, mode = 'foot') {
  mode = mode === 'car' ? 'car' : 'foot';
  const key = [mode, ...from.map(n => n.toFixed(5)), ...to.map(n => n.toFixed(5))].join('|');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let out;
  for (const base of PROVIDERS[mode]) {
    try { out = { ...(await fromProvider(base, from, to)), source: new URL(base).host }; break; } catch { /* next */ }
  }
  if (!out) out = { ...straightLine(from, to, mode), source: 'estimate' };
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  if (!out.fallback) cache.set(key, { t: Date.now(), v: out });
  return out;
}
module.exports = { route, haversine };
