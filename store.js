// Storage for data.json, suggestions and the cached map outlines.
// With UPSTASH_REDIS_REST_URL/TOKEN (or Vercel's KV_REST_API_URL/TOKEN) set it uses Redis, which survives restarts on
// serverless hosts such as Vercel. Otherwise it uses plain files (DATA_DIR, default: the project folder).
const fs = require('fs'), path = require('path');
const URL_ = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const redis = !!(URL_ && TOKEN);
const DIR = process.env.DATA_DIR || path.join(__dirname, '..');
const FILES = { data: path.join(DIR, 'data.json'), suggestions: path.join(DIR, 'suggestions.json'), osm: path.join(DIR, 'cache', 'osm-campus.json') };
const SEED = path.join(__dirname, '..', 'data.json'); // the data.json shipped with the code
const cache = {};

async function cmd(...args) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Redis HTTP ' + r.status);
  return j.result;
}
const copy = (name, v) => (name === 'osm' || v === null ? v : JSON.parse(JSON.stringify(v)));

async function get(name) {
  const c = cache[name];
  if (c && Date.now() - c.t < 5000) return copy(name, c.v);
  let v = null;
  if (redis) { const raw = await cmd('GET', 'uniguide:' + name); v = raw ? JSON.parse(raw) : null; }
  else { try { v = JSON.parse(fs.readFileSync(FILES[name], 'utf8')); } catch { v = null; } }
  if (v === null && name === 'data') { // first run: start from the data.json that ships with the code
    v = JSON.parse(fs.readFileSync(SEED, 'utf8'));
    if (redis) await cmd('SET', 'uniguide:data', JSON.stringify(v), 'NX');
  }
  if (v === null && name === 'suggestions') v = [];
  cache[name] = { t: Date.now(), v };
  return copy(name, v);
}

async function set(name, v) {
  const s = JSON.stringify(v, null, name === 'osm' ? 0 : 1);
  if (redis) await cmd('SET', 'uniguide:' + name, s);
  else {
    const f = FILES[name];
    fs.mkdirSync(path.dirname(f), { recursive: true });
    if (name === 'data' && fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
    fs.writeFileSync(f + '.tmp', s); fs.renameSync(f + '.tmp', f);
  }
  cache[name] = { t: Date.now(), v: copy(name, v) };
}
module.exports = { get, set, mode: redis ? 'redis' : 'files' };
