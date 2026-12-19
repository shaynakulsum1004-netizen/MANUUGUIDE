require('dotenv').config();
const fs = require('fs'), path = require('path');
const express = require('express'), helmet = require('helmet'), rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), cookieParser = require('cookie-parser');
const crypto = require('crypto');
const Hours = require('./public/hours.js');
const { route, haversine } = require('./lib/routing');
const footprints = require('./lib/footprints');

const { ADMIN_USER, ADMIN_PASS_HASH, JWT_SECRET, PORT = 3000 } = process.env;
const adminOn = !!(ADMIN_USER && ADMIN_PASS_HASH && JWT_SECRET && JWT_SECRET.length >= 32);
if (!adminOn) console.warn('⚠  Admin panel disabled (no .env). Run "npm run setup" to enable it. The public guide works without it.');
const prod = process.env.NODE_ENV === 'production';
const store = require('./lib/store'); // files, or Redis when its keys are set (see DEPLOY.md)
const idx = fs.readFileSync(path.join(__dirname, 'public', 'map.html'), 'utf8');
const importMap = (idx.match(/<script type="importmap">([\s\S]*?)<\/script>/) || [])[1] || '';
const importHash = "'sha256-" + require('crypto').createHash('sha256').update(importMap).digest('base64') + "'";
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", importHash],
  connectSrc: ["'self'"],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://server.arcgisonline.com', 'https://services.arcgisonline.com'],
  styleSrc: ["'self'", "'unsafe-inline'"],
  fontSrc: ["'self'", 'data:'],
  workerSrc: ["'self'", 'blob:'], frameSrc: ["'none'"], objectSrc: ["'none'"],
  'upgrade-insecure-requests': prod ? [] : null
} } }));
app.use(express.json({ limit: '300kb' }));
app.use(cookieParser());

const readData = () => store.get('data');
const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); // lets async handlers report errors
const withStatus = b => ({ ...b, status: Hours.status(b.hours), sections: (b.sections || []).map(s => ({ ...s, status: Hours.status(s.hours) })) });
const api = express.Router();
api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// ---------- public API ----------
api.get('/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
api.get('/data', ah(async (req, res) => res.json(await readData())));
api.get('/buildings', ah(async (req, res) => {
  const d = await readData(), q = String(req.query.q || '').toLowerCase().trim(), cat = req.query.cat, open = req.query.open === '1';
  let list = d.buildings.map(withStatus);
  if (cat) list = list.filter(b => b.cat === cat);
  if (open) list = list.filter(b => b.status.state === 'open');
  if (q) list = list.filter(b => [b.name, b.gname, b.short, b.school, b.dean, b.note, b.plus, ...(b.depts || []), ...(b.tenants || [])].join(' ').toLowerCase().includes(q));
  res.json({ campus: d.campus, buildings: list });
}));
api.get('/buildings/:id', ah(async (req, res) => {
  const b = (await readData()).buildings.find(x => x.id === req.params.id);
  b ? res.json(withStatus(b)) : res.status(404).json({ error: 'Not found' });
}));
api.get('/footprints', async (req, res) => {
  try { res.set('Cache-Control', 'public, max-age=3600').json(await footprints.get((await readData()).campus)); }
  catch (e) { res.json({ buildings: [], roads: [], source: 'unavailable' }); }
});
const routeLimit = rateLimit({ windowMs: 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many route requests. Please wait a minute.' } });
api.get('/route', routeLimit, async (req, res) => {
  const pt = s => { const m = String(s || '').match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/); if (!m) return null; const a = [+m[1], +m[2]]; return Math.abs(a[0]) <= 90 && Math.abs(a[1]) <= 180 ? a : null; };
  const from = pt(req.query.from), to = pt(req.query.to);
  if (!from || !to) return res.status(400).json({ error: 'Use ?from=lat,lng&to=lat,lng' });
  if (haversine(from, to) > 150000) return res.status(400).json({ error: 'Start is too far away for in-app directions. Use Google Maps.' });
  res.json(await route(from, to, req.query.mode));
});

// ---------- admin ----------
function admin(req, res, next) {
  if (!adminOn) return res.status(503).json({ error: 'Admin disabled. Run npm run setup.' });
  try {
    const t = jwt.verify(req.cookies.token || '', JWT_SECRET);
    if (t.role !== 'admin') throw 0;
    if (req.method !== 'GET' && req.get('X-Requested-With') !== 'uniguide') return res.status(403).json({ error: 'Blocked' });
    next();
  } catch { res.status(401).json({ error: 'Login required' }); }
}
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again in 15 minutes.' } });
api.post('/login', loginLimit, async (req, res) => {
  if (!adminOn) return res.status(503).json({ error: 'Admin disabled. Run npm run setup.' });
  const { user = '', pass = '' } = req.body || {};
  const ok = typeof user === 'string' && typeof pass === 'string' && user === ADMIN_USER && await bcrypt.compare(pass, ADMIN_PASS_HASH);
  if (!ok) return res.status(401).json({ error: 'Wrong username or password' });
  res.cookie('token', jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '2h' }), { httpOnly: true, sameSite: 'strict', secure: prod, maxAge: 2 * 3600 * 1000 });
  res.json({ ok: true });
});
api.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
api.get('/me', admin, (req, res) => res.json({ admin: true }));

const str = (v, n, opt) => (opt && v === undefined) || (typeof v === 'string' && v.length <= n);
const strs = (v, n, m) => v === undefined || (Array.isArray(v) && v.length <= m && v.every(x => str(x, n)));
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
const validB = b => b && /^[a-z0-9_-]{1,20}$/.test(b.id) && str(b.name, 120) && str(b.short, 40, 1) && str(b.gname, 120, 1) && str(b.cat, 30) && str(b.hours, 250) &&
  str(b.note, 400) && num(b.lat, 17, 18) && num(b.lng, 78, 79) && str(b.plus, 20, 1) && str(b.address, 200, 1) && str(b.phone, 80, 1) &&
  str(b.email, 120, 1) && str(b.dean, 120, 1) && str(b.school, 120, 1) && strs(b.depts, 120, 30) && strs(b.tenants, 160, 20) &&
  (b.sections === undefined || (Array.isArray(b.sections) && b.sections.length <= 10 && b.sections.every(s => str(s.name, 60) && str(s.hours, 250)))) &&
  (b.floors === undefined || num(b.floors, 1, 20)) && (b.rot === undefined || num(b.rot, -360, 360)) && (b.osm === undefined || num(b.osm, 1, 1e13)) && (b.unplaced === undefined || typeof b.unplaced === 'boolean') && (b.size === undefined || (Array.isArray(b.size) && b.size.length === 2 && b.size.every(n => num(n, 4, 120))));
api.put('/data', admin, ah(async (req, res) => {
  const d = req.body;
  if (!Array.isArray(d?.buildings) || d.buildings.length > 150 || !d.buildings.every(validB) || new Set(d.buildings.map(b => b.id)).size !== d.buildings.length) return res.status(400).json({ error: 'Invalid data' });
  await store.set('data', { campus: (await readData()).campus, buildings: d.buildings });
  res.json({ ok: true });
}));

// ---------- suggestions: anyone can send, only admin can read / act ----------
const readSug = () => store.get('suggestions');
const writeSug = a => store.set('suggestions', a);
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const sugLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 6, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many suggestions from this connection. Please try again in an hour.' } });
api.post('/suggestions', sugLimit, ah(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // honeypot: bots fill hidden fields
  const type = ['new', 'correction', 'review'].includes(b.type) ? b.type : null;
  const s = { id: crypto.randomBytes(6).toString('hex'), at: new Date().toISOString(), status: 'new', type,
    name: clean(b.name, 120), building: clean(b.building, 20), details: clean(b.details, 1000), contact: clean(b.contact, 120) };
  if (!type) return res.status(400).json({ error: 'Choose what you want to send.' });
  if (s.details.length < 5) return res.status(400).json({ error: 'Please write a few words of detail.' });
  if (type === 'new' && s.name.length < 2) return res.status(400).json({ error: 'Please enter the place name.' });
  if (type !== 'new') { if (!(await readData()).buildings.some(x => x.id === s.building)) return res.status(400).json({ error: 'Choose a building from the list.' }); }
  if (b.lat !== undefined && b.lat !== '' || b.lng !== undefined && b.lng !== '') {
    const la = Number(b.lat), ln = Number(b.lng);
    if (!num(la, 17, 18) || !num(ln, 78, 79)) return res.status(400).json({ error: 'Coordinates must be near MANUU (for example 17.4250, 78.3641).' });
    s.lat = +la.toFixed(6); s.lng = +ln.toFixed(6);
  }
  if (type === 'review' && b.rating !== undefined && b.rating !== '') { const r = Number(b.rating); if (!Number.isInteger(r) || r < 1 || r > 5) return res.status(400).json({ error: 'Rating must be 1 to 5.' }); s.rating = r; }
  const all = await readSug(); all.unshift(s); await writeSug(all.slice(0, 500));
  res.json({ ok: true });
}));
api.get('/suggestions', admin, ah(async (req, res) => res.json(await readSug())));
api.post('/suggestions/:id', admin, ah(async (req, res) => {
  const all = await readSug(), s = all.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Not found' });
  const act = req.body?.action;
  if (['new', 'done', 'rejected'].includes(act)) s.status = act;
  else if (act === 'apply') {
    const d = await readData();
    if (s.type === 'new') {
      const placed = s.lat !== undefined;
      d.buildings.unshift({ id: 'b' + crypto.randomBytes(3).toString('hex'), name: s.name, short: s.name.slice(0, 40), cat: 'Facility', hours: '', note: s.details.slice(0, 400),
        lat: placed ? s.lat : d.campus.lat, lng: placed ? s.lng : d.campus.lng, floors: 2, size: [28, 18], ...(placed ? {} : { unplaced: true }) });
    } else if (s.type === 'correction' && s.lat !== undefined) {
      const b = d.buildings.find(x => x.id === s.building); if (!b) return res.status(404).json({ error: 'Building no longer exists' });
      b.lat = s.lat; b.lng = s.lng; delete b.unplaced; delete b.osm;
    } else return res.status(400).json({ error: 'Nothing to apply for this suggestion.' });
    await store.set('data', d);
    s.status = 'done';
  } else return res.status(400).json({ error: 'Unknown action' });
  await writeSug(all); res.json({ ok: true });
}));
api.delete('/suggestions/:id', admin, ah(async (req, res) => { await writeSug((await readSug()).filter(x => x.id !== req.params.id)); res.json({ ok: true }); }));
app.use('/api', api);
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'three'), { maxAge: '7d', index: false, dotfiles: 'deny' }));
app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'deny' }));
app.use((req, res) => res.status(404).type('text').send('Not found'));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Server error' }); });
if (require.main === module) app.listen(PORT, () => console.log(`MANUU UniGuide running at http://localhost:${PORT}${adminOn ? '  (admin: /admin.html)' : ''}`));
module.exports = app;
