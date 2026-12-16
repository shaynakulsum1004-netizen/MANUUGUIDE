import { createCampus, CAT_COLOR } from './scene.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const H = window.Hours;
const ICON = {
  Academic: 'M12 3L1 9l11 6 9-4.9V17h2V9L12 3zm-6 11.2v3.3c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.3l-6 3.3-6-3.3z',
  Admin: 'M20 7h-4V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM10 5h4v2h-4z',
  Study: 'M18 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12V2zM6 4h5v8l-2.5-1.5L6 12z',
  Health: 'M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4z',
  Food: 'M11 9H9V2H7v7H5V2H3v7a4 4 0 003 3.9V22h2v-9.1A4 4 0 0011 9zm5-3v8h2.5v8H21V2c-2.8 0-5 2.2-5 4z',
  Stay: 'M7 13a3 3 0 100-6 3 3 0 000 6zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9a4 4 0 00-4-4z',
  Landmark: 'M12 2a7 7 0 00-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 1112 6.5a2.5 2.5 0 010 5z',
  Facility: 'M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.6 5.8 21.2l1.4-7L2 9.4l7-.9z',
  Research: 'M9 2v2h1v5.2L4.5 19a2 2 0 001.8 3h11.4a2 2 0 001.8-3L14 9.2V4h1V2H9zm2 2h2v5.7l.3.5 1.4 2.8h-5.4l1.4-2.8.3-.5V4z'
};
const icon = c => `<svg viewBox="0 0 24 24"><path d="${ICON[c] || ICON.Landmark}"/></svg>`;
const mobile = () => matchMedia('(max-width:820px)').matches;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } } };

const S = { data: null, list: [], cat: 'All', term: '', openOnly: false, sel: null, from: 'me', mode: 'foot', user: null, userWatch: null, route: null };
const app = $('app'), panel = $('panel');
let campus;

function toast(msg, ms = 4200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); }
const fmtDist = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + ' km';
const fmtTime = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : ''); };
const statusOf = b => H.status(b.hours);
const hav = (a, b) => { const r = x => x * Math.PI / 180, dl = r(b[0] - a[0]), dg = r(b[1] - a[1]), h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dg / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };

// ---------------- list / search ----------------
const hay = b => [b.name, b.gname, b.short, b.school, b.dean, b.plus, b.note, b.cat, ...(b.depts || []), ...(b.tenants || [])].join(' ').toLowerCase();
function matches(b, term) { return term ? [...(b.depts || []), ...(b.tenants || [])].filter(x => x.toLowerCase().includes(term)) : []; }
function filtered() {
  const t = S.term.trim().toLowerCase();
  return S.data.buildings.filter(b => (S.cat === 'All' || b.cat === S.cat) && (!t || hay(b).includes(t)) && (!S.openOnly || statusOf(b).state === 'open'));
}
function drawList() {
  const t = S.term.trim().toLowerCase(), L = filtered();
  $('count').textContent = L.length + ' of ' + S.data.buildings.length;
  $('list').innerHTML = L.map(b => {
    const st = statusOf(b), m = matches(b, t);
    return `<li><button class="item${b.id === S.sel ? ' sel' : ''}" data-id="${esc(b.id)}" style="--c:${CAT_COLOR[b.cat] || '#0e8a5f'}">
      <span class="ico">${icon(b.cat)}</span>
      <span class="t"><b>${esc(b.name)}</b><small>${m.length ? `<span class="match">${esc(m[0])}</span> · ` : ''}${esc(b.school || b.cat)}${b.unplaced ? ' · location not set' : st.detail ? ' · ' + esc(st.detail) : ''}</small></span>
      <span class="badge s-${st.state}">${st.state === 'open' ? 'Open' : st.state === 'closed' ? 'Closed' : 'N/A'}</span></button></li>`;
  }).join('') || '<li class="empty">No places match. Try another word or clear the filters.</li>';
}
function drawChips() {
  const cats = ['All', ...new Set(S.data.buildings.map(b => b.cat))];
  $('chips').innerHTML = cats.map(c => `<button class="chip${c === S.cat ? ' on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
}

// ---------------- detail panel ----------------
function originOptions(b) {
  const o = [['me', '📍 My current location'], ['gate', 'Main Gate (Bab-e-Ilm)']];
  S.data.buildings.filter(x => x.id !== b.id && x.id !== 'gate' && !x.unplaced).forEach(x => o.push([x.id, x.name]));
  return o.map(([v, l]) => `<option value="${esc(v)}"${S.from === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
}
function hoursBlock(b) {
  const today = H.istNow().day;
  const rows = H.week(b.hours).map(d => `<tr class="${d.day === today ? 'today' : ''}"><td>${d.name}</td><td>${esc(d.text)}</td></tr>`).join('');
  const secs = (b.sections || []).map(s => { const st = H.status(s.hours); return `<div class="sect"><div>${esc(s.name)}<small>${esc(H.week(s.hours).filter((d, i, a) => a.findIndex(x => x.text === d.text) === i).map(d => d.text).join(' · '))}</small></div><span class="badge s-${st.state}">${esc(st.detail && st.state === 'open' ? st.detail : st.label)}</span></div>`; }).join('');
  return `<div class="sec"><h3>Timings</h3>${secs ? secs + '<div style="height:8px"></div>' : ''}<table class="hrs">${rows}</table></div>`;
}
function renderPanel(b) {
  const st = statusOf(b), c = CAT_COLOR[b.cat] || '#0e8a5f', t = S.term.trim().toLowerCase();
  const tags = a => (a || []).map(x => `<span class="tag${t && x.toLowerCase().includes(t) ? ' hit' : ''}">${esc(x)}</span>`).join('');
  const tel = b.phone ? b.phone.split(/\s*\/\s*/)[0].replace(/\s*\(.*$/, '') : '';
  panel.style.setProperty('--c', c);
  panel.innerHTML = `
  <div class="ph"><button class="x" data-act="close" aria-label="Close">×</button>
    <h2>${esc(b.name)}</h2><div class="sub">${esc(b.school && b.school !== b.name ? b.school : b.cat)}</div>
    <div class="st s-${st.state}" style="color:var(--${st.state === 'open' ? 'ok' : st.state === 'closed' ? 'no' : 'na'})">${esc(st.label)}${st.detail ? ` <span>· ${esc(st.detail)}</span>` : ''}</div></div>
  <div class="acts">
    ${b.unplaced ? '' : '<button class="btn p" data-act="dir">Directions</button>'}
    ${tel ? `<a class="btn" href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">Call</a>` : ''}
    ${b.email ? `<a class="btn" href="mailto:${esc(b.email)}">Email</a>` : ''}
    <button class="btn" data-act="share">Share</button>
  </div>
  ${b.unplaced ? '<div class="sec"><div class="unp"><b>Exact location not set yet.</b> This place is listed with its details, but it has no pin on the map and no directions until the campus administrator places it.</div></div>' : `<div class="sec" id="dirSec"><h3>Route</h3><div class="dir">
    <div class="ctl"><select id="from" aria-label="Start from">${originOptions(b)}</select>
      <div class="seg" role="group" aria-label="Travel mode"><button data-mode="foot" class="${S.mode === 'foot' ? 'on' : ''}">🚶 Walk</button><button data-mode="car" class="${S.mode === 'car' ? 'on' : ''}">🚗 Drive</button></div></div>
    <div id="dirOut"><p class="warn">Pick a start point and tap <b>Directions</b> to draw the route on the 3D map.</p></div></div></div>`}
  ${hoursBlock(b)}
  <div class="sec"><h3>About</h3><p style="font-size:14px">${esc(b.note)}</p>
    <div style="height:8px"></div>
    ${b.address ? `<div class="row"><span class="k">Address</span><span>${esc(b.address)}</span></div>` : ''}
    ${b.gname ? `<div class="row"><span class="k">Google Maps name</span><span>${esc(b.gname)}</span></div>` : ''}
    ${b.plus ? `<div class="row"><span class="k">Plus code</span><span>${esc(b.plus)} · <button class="copy" data-act="copy" data-v="${esc(b.plus)} Hyderabad">copy</button></span></div>` : ''}
    ${b.dean ? `<div class="row"><span class="k">Dean</span><span>${esc(b.dean)}</span></div>` : ''}
    ${b.phone ? `<div class="row"><span class="k">Phone</span><span>${esc(b.phone)}</span></div>` : ''}
    ${b.email ? `<div class="row"><span class="k">Email</span><span><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></span></div>` : ''}
  </div>
  ${b.depts?.length ? `<div class="sec"><h3>${b.school ? 'Departments & sections' : 'Programmes'}</h3><div class="tags">${tags(b.depts)}</div></div>` : ''}
  ${b.tenants?.length ? `<div class="sec"><h3>Also here</h3><ul class="bul">${b.tenants.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  ${b.unplaced ? '' : `<div class="sec"><a class="btn" target="_blank" rel="noopener" href="${gmaps(b)}">Open in Google Maps ↗</a></div>`}`;
}
function gmaps(b, withOrigin) {
  let u = `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}&travelmode=${S.mode === 'car' ? 'driving' : 'walking'}`;
  if (withOrigin) u += `&origin=${withOrigin[0]},${withOrigin[1]}`;
  return u;
}

let scene;
function select(id, { fly = true, hash = true } = {}) {
  const b = S.data.buildings.find(x => x.id === id);
  if (!b) return;
  S.sel = id; clearRoute(true); renderPanel(b);
  panel.hidden = false; requestAnimationFrame(() => panel.classList.add('open')); panel.scrollTop = 0;
  app.classList.add('detail'); if (mobile()) app.classList.remove('list-open');
  syncInsets(); scene.select(id, { fly }); drawList();
  if (hash) history.replaceState(null, '', '#b=' + id);
  $('hint').classList.add('gone');
}
function close() {
  S.sel = null; panel.classList.remove('open'); app.classList.remove('detail'); clearRoute(true);
  setTimeout(() => { if (!S.sel) panel.hidden = true; }, 400);
  scene.select(null); syncInsets(); drawList(); history.replaceState(null, '', location.pathname);
}
function syncInsets() { const m = mobile(); scene.setInsets(!m && app.classList.contains('list-open') ? 384 : 0, !m && S.sel ? 432 : 0, m && (S.sel || app.classList.contains('list-open')) ? innerHeight * (S.sel ? .5 : .4) : 0); }

// ---------------- location + routing ----------------
function locate(quiet) {
  return new Promise((ok, bad) => {
    if (!navigator.geolocation) return bad(new Error('Location is not supported in this browser.'));
    navigator.geolocation.getCurrentPosition(p => {
      S.user = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      scene.setUser(S.user.lat, S.user.lng, S.user.acc);
      if (!S.userWatch) S.userWatch = navigator.geolocation.watchPosition(q => { S.user = { lat: q.coords.latitude, lng: q.coords.longitude, acc: q.coords.accuracy }; scene.setUser(S.user.lat, S.user.lng, S.user.acc); }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
      ok(S.user);
    }, e => bad(new Error(e.code === 1 ? 'Location permission was denied. Allow it in your browser, or pick a start point.' : 'Could not get your location.')), { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 });
  });
}
function clearRoute(silent) { S.route = null; scene.clearRoute(); const o = $('dirOut'); if (o && !silent) o.innerHTML = '<p class="warn">Route cleared.</p>'; }

async function runRoute() {
  const b = S.data.buildings.find(x => x.id === S.sel); if (!b) return;
  const out = $('dirOut'); out.innerHTML = '<p class="warn">Finding the best route…</p>';
  let from, label;
  if (S.from === 'me') {
    try { await locate(); } catch (e) { toast(e.message + ' Using the Main Gate instead.'); S.from = 'gate'; const f = $('from'); if (f) f.value = 'gate'; }
  }
  if (S.from === 'me') { from = [S.user.lat, S.user.lng]; label = 'your location'; }
  else { const o = S.data.buildings.find(x => x.id === S.from); from = [o.lat, o.lng]; label = o.name; }
  const to = [b.lat, b.lng];
  const far = hav(from, [campus.lat, campus.lng]);
  let note = '';
  if (S.from === 'me' && far > 2500 && S.mode === 'foot' && !S.modeTouched) { S.mode = 'car'; panel.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === 'car')); note = `You are ${fmtDist(far)} from campus, so driving is selected. `; }
  if (S.from === b.id) { out.innerHTML = '<p class="warn">You are already here.</p>'; return; }
  let r;
  try { r = await (await fetch(`/api/route?from=${from[0]},${from[1]}&to=${to[0]},${to[1]}&mode=${S.mode}`)).json(); if (r.error) throw new Error(r.error); }
  catch (e) { out.innerHTML = `<p class="warn">${esc(e.message || 'Route failed.')} <a target="_blank" rel="noopener" href="${gmaps(b, S.from === 'me' ? null : from)}">Open in Google Maps</a></p>`; return; }
  if (S.sel !== b.id) return;
  S.route = r;
  const box = scene.setRoute(r.coords, { showStart: S.from !== 'me' });
  if (box) scene.flyToRoute(box); else if (S.from === 'me') scene.select(b.id);
  if (mobile()) panel.scrollTo({ top: 0 });
  const acc = S.from === 'me' && S.user.acc > 150 ? `<p class="warn">Location accuracy is low (±${Math.round(S.user.acc)} m), so the start point may be off.</p>` : '';
  out.innerHTML = `<div class="sum"><b>${fmtTime(r.duration)}</b><span>${fmtDist(r.distance)} · from ${esc(label)}</span></div>
    ${note ? `<p class="warn">${esc(note)}</p>` : ''}${acc}
    ${r.fallback ? '<p class="warn">Live routing is unavailable right now, so this is a straight-line estimate, not a path.</p>' : ''}
    <div class="acts" style="padding:6px 0 0"><a class="btn" target="_blank" rel="noopener" href="${gmaps(b, S.from === 'me' ? null : from)}">Google Maps ↗</a><button class="btn" data-act="clear">Clear route</button></div>
    <ol class="steps">${(r.steps || []).map(s => `<li>${esc(s.text)}${s.distance ? `<span>${fmtDist(s.distance)}</span>` : ''}</li>`).join('')}</ol>`;
}

// ---------------- route planner ----------------
let pMode = 'foot';
function fillPlanner() {
  const placed = S.data.buildings.filter(b => !b.unplaced), opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  $('pFrom').innerHTML = opt('me', '📍 My current location', true) + placed.map(b => opt(b.id, b.name)).join('');
  $('pTo').innerHTML = placed.map(b => opt(b.id, b.name, b.id === 'lib')).join('');
}
$('pMode').addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; pMode = m; $('pMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === e.target)); });
$('pGo').addEventListener('click', () => {
  const f = $('pFrom').value, t = $('pTo').value;
  if (f === t) return toast('Choose two different places.');
  S.from = f; S.mode = pMode; S.modeTouched = true; select(t); runRoute();
});

// ---------------- events ----------------
$('q').addEventListener('input', e => { S.term = e.target.value; drawList(); });
$('chips').addEventListener('click', e => { const c = e.target.dataset.c; if (!c) return; S.cat = c; drawChips(); drawList(); });
$('openOnly').addEventListener('change', e => { S.openOnly = e.target.checked; drawList(); });
$('list').addEventListener('click', e => { const it = e.target.closest('[data-id]'); if (it) select(it.dataset.id); });
panel.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'), m = e.target.closest('[data-mode]');
  if (m) { S.mode = m.dataset.mode; S.modeTouched = true; panel.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === m)); if (S.route) runRoute(); return; }
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'close') close();
  else if (act === 'dir') { $('dirSec').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); runRoute(); }
  else if (act === 'clear') { clearRoute(); scene.select(S.sel); }
  else if (act === 'copy') { try { await navigator.clipboard.writeText(a.dataset.v); toast('Plus code copied'); } catch { toast(a.dataset.v); } }
  else if (act === 'share') {
    const url = location.href, b = S.data.buildings.find(x => x.id === S.sel);
    if (navigator.share) { try { await navigator.share({ title: b.name, text: b.name + ' – MANUU Campus Guide', url }); } catch { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); } }
  }
});
panel.addEventListener('change', e => { if (e.target.id === 'from') { S.from = e.target.value; if (S.route) runRoute(); } });
$('bIn').onclick = () => scene.zoom(.72); $('bOut').onclick = () => scene.zoom(1.4);
$('bRotL').onclick = () => scene.rotate(.5); $('bRotR').onclick = () => scene.rotate(-.5);
$('bTilt').onclick = () => scene.tilt(scene.camera.position.y > 200 ? .3 : -.3);
$('bNorth').onclick = () => scene.northUp(); $('bHome').onclick = () => { if (S.sel) close(); scene.resetView(); };
$('bList').onclick = () => { app.classList.toggle('list-open'); if (mobile() && S.sel) close(); syncInsets(); };
$('bLoc').onclick = async () => { try { const u = await locate(); const [x, z] = scene.toXZ(u.lat, u.lng); if (Math.abs(x) > 500 || Math.abs(z) > 500) toast(`You are ${fmtDist(hav([u.lat, u.lng], [campus.lat, campus.lng]))} from campus.`); else { scene.controls.target.set(x, 0, z); scene.zoom(.6); } } catch (e) { toast(e.message); } };
function setNight(n, instant) { document.documentElement.dataset.theme = n ? 'dark' : 'light'; scene.setNight(n, instant); store.set('night', n ? '1' : '0'); }
$('bNight').onclick = () => setNight(!scene.night);
addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); app.classList.add('list-open'); syncInsets(); $('q').focus(); }
  else if (e.key === 'Escape') { if (document.activeElement === $('q') && $('q').value) { $('q').value = ''; S.term = ''; drawList(); } else if (S.sel) close(); }
});
addEventListener('hashchange', () => { const m = location.hash.match(/b=([\w-]+)/); if (m && m[1] !== S.sel) select(m[1]); });
addEventListener('resize', syncInsets);
setInterval(() => { drawList(); if (S.sel) { const b = S.data.buildings.find(x => x.id === S.sel); const st = statusOf(b), el = panel.querySelector('.st'); if (el) { el.className = 'st s-' + st.state; el.style.color = `var(--${st.state === 'open' ? 'ok' : st.state === 'closed' ? 'no' : 'na'})`; el.innerHTML = esc(st.label) + (st.detail ? ` <span>· ${esc(st.detail)}</span>` : ''); } } }, 60000);
setInterval(() => { const c = $('compass'); if (c && scene) c.style.transform = `rotate(${scene.heading}rad)`; }, 120);
setTimeout(() => $('hint').classList.add('gone'), 12000);

// ---------------- boot ----------------
(async function boot() {
  try {
    S.data = await (await fetch('/api/data')).json(); campus = S.data.campus;
    scene = createCampus($('gl'), $('labels'), { lat0: campus.lat, lng0: campus.lng });
  } catch (e) { $('loading').innerHTML = '<span>Could not start the 3D map. Your browser may not support WebGL.</span>'; console.error(e); return; }
  window.__scene = scene;
  scene.onPick = id => select(id);
  const stored = store.get('night'); setNight(stored != null ? stored === '1' : matchMedia('(prefers-color-scheme:dark)').matches, true);
  if (mobile()) app.classList.remove('list-open');
  scene.setBuildings(S.data.buildings);
  const qp = new URLSearchParams(location.search); if (qp.get('cat')) S.cat = qp.get('cat'); if (qp.get('q')) { S.term = qp.get('q'); $('q').value = S.term; }
  drawChips(); fillPlanner(); drawList(); syncInsets();
  const m = location.hash.match(/b=([\w-]+)/); if (m) select(m[1]);
  $('loading').classList.add('done');
  scene.loadImagery((st, ok, n) => { if (st === 'none') { toast('Satellite imagery could not load (offline?). Showing a simplified ground.'); $('attr').textContent = 'Buildings © OpenStreetMap contributors'; } else if (st === 'partial') toast('Some satellite tiles failed to load.'); });
  scene.loadFootprints('/api/footprints').then(r => { if (r) console.info('[map] footprints', r); });
})();
