// Satellite top-down editor: drag / rotate / resize buildings, link them to real OSM outlines.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HDR = { 'Content-Type': 'application/json', 'X-Requested-With': 'uniguide' };
const COL = { Academic: '#0e8a5f', Admin: '#5b6b8c', Study: '#1f78a8', Health: '#d2493d', Food: '#e0922a', Landmark: '#7b55b8', Stay: '#a47a3e', Research: '#2d9c9c', Facility: '#b0568a' };
const D2R = Math.PI / 180;

let D, FP = [], sel = null, dirty = false, mode = null; // mode: 'pick' | 'place'
const view = { lat: 17.4267, lng: 78.3619, z: 18 };
const cv = $('cv'), g = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;

// ---------- web-mercator helpers ----------
const wp = (lat, lng, z) => { const s = 256 * 2 ** z, r = lat * D2R; return [(lng + 180) / 360 * s, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * s]; };
const ll = (x, y, z) => { const s = 256 * 2 ** z, n = Math.PI * (1 - 2 * y / s); return [Math.atan(Math.sinh(n)) / D2R, x / s * 360 - 180]; };
const mpp = () => 156543.03392 * Math.cos(view.lat * D2R) / 2 ** view.z;
const toScreen = (lat, lng) => { const c = wp(view.lat, view.lng, view.z), p = wp(lat, lng, view.z); return [p[0] - c[0] + W / 2, p[1] - c[1] + H / 2]; };
const toLL = (sx, sy) => { const c = wp(view.lat, view.lng, view.z); return ll(sx - W / 2 + c[0], sy - H / 2 + c[1], view.z); };

// ---------- tiles ----------
const tiles = new Map();
function tile(z, x, y) {
  const k = z + '/' + x + '/' + y; let t = tiles.get(k);
  if (!t) { t = { img: new Image(), ok: false }; t.img.onload = () => { t.ok = true; draw(); }; t.img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`; tiles.set(k, t); if (tiles.size > 400) tiles.delete(tiles.keys().next().value); }
  return t;
}

// ---------- geometry ----------
const placed = b => !b.unplaced;
const sizeOf = b => b.size || [28, 18];
function rectHit(b, sx, sy) {
  const [cx, cy] = toScreen(b.lat, b.lng), k = 1 / mpp(), [w, d] = sizeOf(b);
  const a = (b.rot || 0) * D2R, dx = sx - cx, dy = sy - cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); // inverse of canvas rotate(-rot)
  return Math.abs(lx) <= w * k / 2 + 3 && Math.abs(ly) <= d * k / 2 + 3;
}
function ringScreen(f) { return f.ring.map(p => toScreen(p[0], p[1])); }
function pip(pts, x, y) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; }
const centroid = f => [f.ring.reduce((s, p) => s + p[0], 0) / f.ring.length, f.ring.reduce((s, p) => s + p[1], 0) / f.ring.length];

// ---------- drawing ----------
function draw() {
  if (!D) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#1b2a22'; g.fillRect(0, 0, W, H);
  const z = view.z, c = wp(view.lat, view.lng, z), x0 = Math.floor((c[0] - W / 2) / 256), x1 = Math.floor((c[0] + W / 2) / 256), y0 = Math.floor((c[1] - H / 2) / 256), y1 = Math.floor((c[1] + H / 2) / 256);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const t = tile(z, x, y); if (t.ok) g.drawImage(t.img, Math.round(x * 256 - c[0] + W / 2), Math.round(y * 256 - c[1] + H / 2), 257, 257); }
  const linked = new Set(D.buildings.filter(b => b.osm && placed(b)).map(b => b.osm));
  // OSM outlines
  FP.forEach(f => {
    const pts = ringScreen(f); if (pts.every(p => p[0] < -50 || p[0] > W + 50)) return;
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
    const own = D.buildings.find(b => b.osm === f.id && placed(b));
    if (own) { g.fillStyle = (COL[own.cat] || '#0e8a5f') + (own.id === sel ? 'cc' : '88'); g.fill(); g.strokeStyle = own.id === sel ? '#fff' : '#ffffffcc'; g.lineWidth = own.id === sel ? 3 : 1.5; }
    else { g.strokeStyle = mode === 'pick' ? '#ffe14d' : '#ffe14daa'; g.lineWidth = mode === 'pick' ? 2 : 1; if (mode === 'pick') { g.fillStyle = '#ffe14d22'; g.fill(); } }
    g.stroke();
  });
  // building boxes
  const k = 1 / mpp();
  [...D.buildings].filter(placed).sort((a, b) => (a.id === sel) - (b.id === sel)).forEach(b => {
    const [cx, cy] = toScreen(b.lat, b.lng), s = b.id === sel, col = COL[b.cat] || '#0e8a5f';
    if (!(b.osm && linked.has(b.osm) && FP.some(f => f.id === b.osm))) {
      const [w, d] = sizeOf(b); g.save(); g.translate(cx, cy); g.rotate(-(b.rot || 0) * D2R);
      g.fillStyle = col + (s ? 'aa' : '66'); g.strokeStyle = s ? '#fff' : col; g.lineWidth = s ? 3 : 2; g.fillRect(-w * k / 2, -d * k / 2, w * k, d * k); g.strokeRect(-w * k / 2, -d * k / 2, w * k, d * k);
      g.restore();
    }
    g.beginPath(); g.arc(cx, cy, s ? 6 : 4, 0, 7); g.fillStyle = s ? '#fff' : col; g.fill(); g.strokeStyle = '#000a'; g.lineWidth = 1; g.stroke();
    g.font = (s ? '700 13px' : '600 11.5px') + ' "Segoe UI",sans-serif'; const t = b.short || b.name, tw = g.measureText(t).width;
    g.fillStyle = s ? col : '#000b'; g.beginPath(); g.roundRect(cx - tw / 2 - 5, cy - 30, tw + 10, 18, 9); g.fill(); g.fillStyle = '#fff'; g.fillText(t, cx - tw / 2, cy - 17);
  });
  // scale bar
  const m = 50, px = m * k; g.fillStyle = '#fff'; g.fillRect(14, H - 26, px, 3); g.font = '12px sans-serif'; g.fillText(m + ' m', 14, H - 32);
}
function resize() { const r = cv.parentElement.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; draw(); }
new ResizeObserver(resize).observe(cv.parentElement);

// ---------- interaction ----------
let drag = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  drag = { sx, sy, moved: 0, kind: 'pan' };
  if (mode === 'pick' || mode === 'place') return;
  const hit = [...D.buildings].filter(placed).reverse().find(b => rectHit(b, sx, sy) || (b.osm && FP.find(f => f.id === b.osm && pip(ringScreen(f), sx, sy))));
  if (hit) { select(hit.id); drag.kind = 'move'; const [cx, cy] = toScreen(hit.lat, hit.lng); drag.off = [cx - sx, cy - sy]; }
});
cv.addEventListener('pointermove', e => {
  if (!drag) return; const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  drag.moved += Math.abs(sx - drag.sx) + Math.abs(sy - drag.sy);
  if (drag.kind === 'move') { const b = cur(); if (!b) return; const p = toLL(sx + drag.off[0], sy + drag.off[1]); b.lat = +p[0].toFixed(6); b.lng = +p[1].toFixed(6); delete b.osm; touch(); drawForm(true); }
  else { const c = wp(view.lat, view.lng, view.z), p = ll(c[0] - (sx - drag.sx), c[1] - (sy - drag.sy), view.z); view.lat = p[0]; view.lng = p[1]; }
  drag.sx = sx; drag.sy = sy; draw();
});
cv.addEventListener('pointerup', e => {
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, was = drag; drag = null;
  if (!was || was.moved > 5) return;
  const b = cur();
  if (mode === 'place' && b) { const p = toLL(sx, sy); b.lat = +p[0].toFixed(6); b.lng = +p[1].toFixed(6); delete b.unplaced; mode = null; tip(`${b.name} placed. Drag, rotate and resize it to cover the roof.`); touch(); drawList(); drawForm(); draw(); return; }
  if (mode === 'pick' && b) {
    const f = FP.find(f => pip(ringScreen(f), sx, sy));
    if (f) { link(b, f); mode = null; tip('Linked to the real outline.'); } else tip('No outline there. Click inside a yellow outline.');
    return;
  }
});
cv.addEventListener('wheel', e => { e.preventDefault(); const nz = Math.max(16, Math.min(20, view.z + (e.deltaY < 0 ? 1 : -1))); if (nz === view.z) return; const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, p = toLL(sx, sy); view.z = nz; const c = wp(p[0], p[1], nz), q = ll(c[0] - (sx - W / 2), c[1] - (sy - H / 2), nz); view.lat = q[0]; view.lng = q[1]; draw(); }, { passive: false });
$('zi').onclick = () => { view.z = Math.min(20, view.z + 1); draw(); }; $('zo').onclick = () => { view.z = Math.max(16, view.z - 1); draw(); };
$('zc').onclick = () => { view.lat = D.campus.lat; view.lng = D.campus.lng; view.z = 18; draw(); };
addEventListener('keydown', e => {
  const b = cur(); if (!b || !placed(b) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const step = e.shiftKey ? 5 : 1, dl = step / 110574, dg = step / (111320 * Math.cos(b.lat * D2R)); let ch = true;
  if (e.key === 'ArrowUp') b.lat += dl; else if (e.key === 'ArrowDown') b.lat -= dl; else if (e.key === 'ArrowLeft') b.lng -= dg; else if (e.key === 'ArrowRight') b.lng += dg;
  else if (e.key.toLowerCase() === 'q') b.rot = ((b.rot || 0) + 5 + 540) % 360 - 180; else if (e.key.toLowerCase() === 'e') b.rot = ((b.rot || 0) - 5 + 540) % 360 - 180; else ch = false;
  if (ch) { e.preventDefault(); b.lat = +b.lat.toFixed(6); b.lng = +b.lng.toFixed(6); delete b.osm; touch(); drawForm(true); draw(); }
});

// ---------- state / ui ----------
const cur = () => D && D.buildings.find(b => b.id === sel);
function tip(t) { $('tip').textContent = t || ''; }
function touch() { dirty = true; $('msg').textContent = 'Unsaved changes'; }
function select(id) {
  sel = id; mode = null; const b = cur(); drawList(); drawForm();
  if (b && placed(b)) { view.lat = b.lat; view.lng = b.lng; if (view.z < 18) view.z = 19; tip(''); }
  else if (b) { mode = 'place'; tip(`Click on the satellite map where "${b.name}" is.`); }
  draw();
}
function link(b, f) { b.osm = f.id; const c = centroid(f); b.lat = +c[0].toFixed(6); b.lng = +c[1].toFixed(6); delete b.unplaced; touch(); drawForm(); draw(); }
function drawList() {
  const q = $('f').value.toLowerCase(), only = $('onlyUn').checked;
  const L = D.buildings.filter(b => (!q || (b.name + ' ' + (b.short || '')).toLowerCase().includes(q)) && (!only || b.unplaced)).sort((a, b) => (!!b.unplaced === !!a.unplaced ? 0 : b.unplaced ? 1 : -1));
  $('list').innerHTML = L.map(b => `<li><button data-id="${esc(b.id)}" class="${b.id === sel ? 'on' : ''}" style="--c:${COL[b.cat] || '#0e8a5f'}"><i class="dot"></i><span>${esc(b.short || b.name)}<small>${esc(b.cat)}${b.osm ? ' · real outline' : ''}</small></span>${b.unplaced ? '<span class="pill">needs placing</span>' : ''}</button></li>`).join('');
}
$('list').onclick = e => { const b = e.target.closest('[data-id]'); if (b) select(b.dataset.id); };
$('f').oninput = drawList; $('onlyUn').onchange = drawList;
function drawForm(light) {
  const b = cur(), F = $('form');
  if (!b) { F.innerHTML = '<p class="muted">Select a building on the left or on the map.</p>'; return; }
  if (light && document.activeElement && F.contains(document.activeElement) === false) { const set = (id, v) => { const el = $(id); if (el) el.value = v; }; set('lat', b.lat); set('lng', b.lng); set('rot', b.rot || 0); set('rotn', b.rot || 0); return; }
  const [w, d] = sizeOf(b);
  F.innerHTML = `<h3>${esc(b.name)}</h3><p class="muted">${esc(b.cat)}${b.school ? ' · ' + esc(b.school) : ''}</p>
  ${b.unplaced ? '<div class="warn"><b>Not placed yet.</b> Click on its roof on the map.<br><button class="btn" id="bPlace" style="margin-top:6px">Click map to place</button></div>' : `
  ${b.osm ? '<div class="ok">Linked to a real building outline (the 3D map uses its exact shape).</div>' : '<div class="warn">Using a plain box. Link a real outline for the best match.</div>'}
  <div class="row"><button class="btn p" id="bPick">Pick real outline</button><button class="btn" id="bSnap">Snap to nearest</button>${b.osm ? '<button class="btn" id="bUnlink">Unlink</button>' : ''}</div>
  <div class="two"><label>Latitude<input type="number" step="0.00001" id="lat" value="${b.lat}"></label><label>Longitude<input type="number" step="0.00001" id="lng" value="${b.lng}"></label></div>
  <label>Rotation: <b id="rv">${b.rot || 0}</b>°<input type="range" id="rot" min="-180" max="180" step="1" value="${b.rot || 0}"></label>
  <div class="two"><label>Width (m)<input type="number" id="w" min="4" max="120" value="${w}"></label><label>Depth (m)<input type="number" id="d" min="4" max="120" value="${d}"></label></div>
  <label>Floors (3D height)<input type="number" id="fl" min="1" max="20" value="${b.floors || 2}"></label>
  <div class="row"><button class="btn d" id="bUn">Remove from map</button></div>`}
  <p class="muted" style="margin-top:12px">Names, timings and contacts are edited in the <a href="admin.html">details editor</a>.</p>`;
}
$('form').addEventListener('input', e => {
  const b = cur(); if (!b) return; const id = e.target.id, v = parseFloat(e.target.value);
  if (id === 'rot') { b.rot = v; $('rv').textContent = v; } else if (isNaN(v)) return;
  else if (id === 'lat') b.lat = v; else if (id === 'lng') b.lng = v; else if (id === 'w') b.size = [Math.max(4, v), sizeOf(b)[1]]; else if (id === 'd') b.size = [sizeOf(b)[0], Math.max(4, v)]; else if (id === 'fl') b.floors = Math.max(1, Math.min(20, Math.round(v))); else return;
  if (['lat', 'lng'].includes(id)) delete b.osm; touch(); draw();
});
$('form').addEventListener('click', e => {
  const b = cur(); if (!b) return; const id = e.target.id;
  if (id === 'bPlace') { mode = 'place'; tip(`Click on the satellite map where "${b.name}" is.`); }
  else if (id === 'bPick') { if (!FP.length) return tip('No outlines are available yet (server needs internet to download them). Place the box by hand.'); mode = 'pick'; tip('Click inside the yellow outline of this building.'); draw(); }
  else if (id === 'bSnap') { const [cx, cy] = toScreen(b.lat, b.lng); let best = null, bd = 1e9; FP.forEach(f => { const c = centroid(f), s = toScreen(c[0], c[1]), dd = pip(ringScreen(f), cx, cy) ? 0 : Math.hypot(s[0] - cx, s[1] - cy) * mpp(); if (dd < bd) { bd = dd; best = f; } }); if (best && bd < 45) { link(b, best); tip('Snapped to the nearest outline.'); } else tip('No outline within 45 m. Use "Pick real outline" or place the box by hand.'); }
  else if (id === 'bUnlink') { delete b.osm; touch(); drawForm(); draw(); }
  else if (id === 'bUn') { b.unplaced = true; delete b.osm; touch(); drawList(); drawForm(); draw(); }
});
$('save').onclick = async () => {
  const body = { ...D, buildings: D.buildings.map(b => { const o = { ...b }; if (o.osm === undefined) delete o.osm; if (!o.unplaced) delete o.unplaced; if (o.rot === 0) delete o.rot; return o; }) };
  const r = await fetch('/api/data', { method: 'PUT', headers: HDR, body: JSON.stringify(body) });
  if (r.ok) { dirty = false; $('msg').textContent = 'Saved ✓ – live on the site'; } else $('msg').textContent = r.status === 401 ? 'Session expired: sign in again on the admin page' : 'Save failed: check the values';
};
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
$('help').onclick = () => $('dlg').showModal(); $('dx').onclick = () => $('dlg').close();

(async function init() {
  const me = await fetch('/api/me');
  if (me.status !== 200) { $('denied').hidden = false; $('app').hidden = true; return; }
  D = await (await fetch('/api/data')).json();
  view.lat = D.campus.lat; view.lng = D.campus.lng;
  drawList(); drawForm(); resize();
  try { const r = await (await fetch('/api/footprints')).json(); FP = (r.buildings || []).filter(f => f.ring && f.ring.length > 3); tip(FP.length ? `${FP.length} real building outlines loaded (yellow).` : 'No real outlines available yet; you can still place boxes by hand.'); } catch { tip('Outlines unavailable.'); }
  draw();
  let seen = null; try { seen = localStorage.getItem('mapEditorHelp'); localStorage.setItem('mapEditorHelp', '1'); } catch { /* ignore */ }
  if (!seen) $('dlg').showModal();
})();
