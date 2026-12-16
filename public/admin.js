const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'uniguide' };
const CATS = ['Academic', 'Admin', 'Study', 'Health', 'Food', 'Stay', 'Landmark', 'Research', 'Facility'];
let D;
const inp = (i, f, label, v, type = 'text') => `<label>${label}<input data-i="${i}" data-f="${f}" data-t="${type}" value="${esc(v)}"></label>`;
const area = (i, f, label, v) => `<label>${label}<textarea data-i="${i}" data-f="${f}" data-t="lines">${esc(v)}</textarea></label>`;
function render() {
  $('pl').innerHTML = D.buildings.map((b, i) => `<div class="card ed"><b>${esc(b.name)}</b>${b.unplaced ? ' <span class="un">⚠ not placed on map yet – use the <a href="admin-map.html">Map editor</a></span>' : ''}
    ${inp(i, 'name', 'Name', b.name)}
    ${inp(i, 'gname', 'Exact name on Google Maps', b.gname)}
    <div class="two">${inp(i, 'short', 'Short label (on map)', b.short)}<label>Category<select data-i="${i}" data-f="cat" data-t="text">${CATS.map(c => `<option${c === b.cat ? ' selected' : ''}>${c}</option>`).join('')}</select></label></div>
    ${inp(i, 'hours', 'Timings', b.hours)}
    ${area(i, 'sections', 'Timing sections (Name | hours)', (b.sections || []).map(s => s.name + ' | ' + s.hours).join('\n'))}
    ${inp(i, 'note', 'Note', b.note)}
    <div class="two">${inp(i, 'lat', 'Latitude', b.lat, 'num')}${inp(i, 'lng', 'Longitude', b.lng, 'num')}</div>
    <div class="two">${inp(i, 'phone', 'Phone', b.phone)}${inp(i, 'email', 'Email', b.email)}</div>
    <div class="two">${inp(i, 'plus', 'Plus code', b.plus)}${inp(i, 'floors', 'Floors (3D height)', b.floors, 'num')}</div>
    ${inp(i, 'rot', 'Rotation ° (or set in Map editor)', b.rot, 'num')}
    ${inp(i, 'address', 'Address', b.address)}${inp(i, 'school', 'School', b.school)}${inp(i, 'dean', 'Dean', b.dean)}
    ${area(i, 'depts', 'Departments (one per line)', (b.depts || []).join('\n'))}
    ${area(i, 'tenants', 'Also here (one per line)', (b.tenants || []).join('\n'))}
    <button class="btn d" data-del="${i}">Delete building</button></div>`).join('');
}
document.addEventListener('input', e => {
  const t = e.target, i = t.dataset.i; if (i === undefined) return;
  const b = D.buildings[i], f = t.dataset.f, k = t.dataset.t, v = t.value;
  if (k === 'num') b[f] = v === '' ? undefined : parseFloat(v);
  else if (f === 'sections') b.sections = v.split('\n').map(l => l.split('|')).filter(p => p[0].trim()).map(p => ({ name: p[0].trim(), hours: (p[1] || '').trim() }));
  else if (k === 'lines') b[f] = v.split('\n').map(x => x.trim()).filter(Boolean);
  else b[f] = v;
});
document.addEventListener('click', e => { const d = e.target.dataset.del; if (d !== undefined && confirm('Delete "' + D.buildings[d].name + '"?')) { D.buildings.splice(d, 1); render(); } });
$('add').onclick = () => { const n = Date.now().toString(36).slice(-6); D.buildings.unshift({ id: 'b' + n, name: 'New building', short: 'New', cat: 'Academic', lat: D.campus.lat, lng: D.campus.lng, hours: 'Mon-Fri 09:00-17:30', note: '', floors: 2, size: [28, 18], unplaced: true }); render(); window.scrollTo(0, 0); };
async function load() {
  const m = await fetch('/api/me');
  if (m.status !== 200) { $('login').style.display = 'block'; $('app').style.display = 'none'; if (m.status === 503) $('e').textContent = 'Admin is disabled. Run "npm run setup" on the server.'; return; }
  D = await fetch('/api/data').then(r => r.json());
  $('login').style.display = 'none'; $('app').style.display = 'block'; render();
}
$('go').onclick = async () => {
  const r = await fetch('/api/login', { method: 'POST', headers: H, body: JSON.stringify({ user: $('u').value, pass: $('p').value }) });
  const j = await r.json(); $('p').value = '';
  if (r.ok) load(); else $('e').textContent = j.error;
};
$('p').onkeydown = e => { if (e.key === 'Enter') $('go').click(); };
$('save').onclick = async () => {
  const r = await fetch('/api/data', { method: 'PUT', headers: H, body: JSON.stringify(D) });
  $('msg').textContent = r.ok ? 'Saved ✓' : (r.status === 401 ? 'Session expired. Sign in again.' : 'Save failed: check the values (coordinates, lengths).');
  if (r.status === 401) load();
};
$('out').onclick = async () => { await fetch('/api/logout', { method: 'POST', headers: H }); load(); };
load();
