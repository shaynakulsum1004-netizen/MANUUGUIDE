// Real building outlines + paths around the campus from OpenStreetMap (Overpass), cached on disk.
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'cache', 'osm-campus.json');
const MAX_AGE = 30 * 24 * 3600 * 1000;
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
let failedAt = 0, inflight = null;

function query(c, r = 0.0045) { // ~500 m
  const bb = [c.lat - r, c.lng - r * 1.05, c.lat + r, c.lng + r * 1.05].map(n => n.toFixed(5)).join(',');
  return `[out:json][timeout:25];(way["building"](${bb});way["highway"~"^(footway|path|pedestrian|service|residential|unclassified|tertiary|secondary|track|steps)$"](${bb}););out tags geom;`;
}
function simplify(j) {
  const buildings = [], roads = [];
  for (const e of j.elements || []) {
    if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
    const pts = e.geometry.map(g => [+g.lat.toFixed(6), +g.lon.toFixed(6)]);
    const t = e.tags || {};
    if (t.building) {
      if (pts.length < 4) continue;
      const lv = parseFloat(t['building:levels']), h = parseFloat(t.height);
      buildings.push({ id: e.id, name: t.name || '', levels: isNaN(lv) ? null : lv, height: isNaN(h) ? null : h, ring: pts });
    } else roads.push({ id: e.id, type: t.highway, name: t.name || '', pts });
  }
  return { buildings, roads };
}
async function fetchOverpass(campus) {
  let err;
  for (const ep of ENDPOINTS) {
    try {
      const r = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(query(campus)), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'manuu-uniguide/2.0' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return simplify(await r.json());
    } catch (e) { err = e; }
  }
  throw err;
}
function readCache() { try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return j.buildings ? j : null; } catch { return null; } }

async function get(campus) {
  const c = readCache();
  const fresh = c && Date.now() - c.fetchedAt < MAX_AGE;
  if (fresh) return c;
  if (Date.now() - failedAt < 5 * 60 * 1000) return c || { buildings: [], roads: [], source: 'unavailable' };
  inflight = inflight || fetchOverpass(campus).then(d => {
    const out = { ...d, fetchedAt: Date.now(), source: 'OpenStreetMap contributors (ODbL)' };
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(out)); fs.renameSync(FILE + '.tmp', FILE);
    return out;
  }).catch(e => { failedAt = Date.now(); console.warn('[footprints] Overpass unavailable:', e.message); return null; }).finally(() => { inflight = null; });
  const fetched = await inflight;
  return fetched || c || { buildings: [], roads: [], source: 'unavailable' };
}
module.exports = { get };
