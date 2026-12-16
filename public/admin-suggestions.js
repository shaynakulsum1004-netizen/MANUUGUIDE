const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'uniguide' };
const TYPE = { new: 'Missing place', correction: 'Correction', review: 'Feedback' };
let S = [], B = {};
function draw() {
  const f = $('flt').value, list = S.filter(s => f === 'all' || s.status === f);
  $('list').innerHTML = list.map(s => {
    const b = B[s.building], canApply = s.status !== 'done' && (s.type === 'new' || (s.type === 'correction' && s.lat !== undefined));
    return `<div class="card ed"><b>${esc(TYPE[s.type])}${s.name ? ': ' + esc(s.name) : ''}</b><div class="help">${new Date(s.at).toLocaleString()} · ${esc(s.status)}${s.rating ? ' · ' + '★'.repeat(s.rating) : ''}</div>
    ${b ? `<p>Building: <b>${esc(b.name)}</b></p>` : ''}<p>${esc(s.details)}</p>
    ${s.lat !== undefined ? `<p>Coordinates: <code>${s.lat}, ${s.lng}</code> · <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}">Check on Google Maps</a></p>` : ''}
    ${s.contact ? `<p class="help">Contact: ${esc(s.contact)}</p>` : ''}
    <div class="bar" style="position:static">${canApply ? `<button class="btn p" data-id="${s.id}" data-a="apply">${s.type === 'new' ? 'Add to map' : 'Apply new pin'}</button>` : ''}
    <button class="btn" data-id="${s.id}" data-a="done">Mark done</button><button class="btn" data-id="${s.id}" data-a="rejected">Reject</button><button class="btn d" data-id="${s.id}" data-a="del">Delete</button></div></div>`;
  }).join('') || '<p class="help">Nothing here.</p>';
}
async function load() {
  const m = await fetch('/api/me');
  if (m.status !== 200) { $('need').style.display = 'block'; return; }
  const [s, d] = await Promise.all([fetch('/api/suggestions').then(r => r.json()), fetch('/api/data').then(r => r.json())]);
  S = s; B = Object.fromEntries(d.buildings.map(b => [b.id, b]));
  $('app').style.display = 'block'; draw();
}
$('flt').onchange = draw;
$('list').onclick = async e => {
  const id = e.target.dataset.id, a = e.target.dataset.a; if (!id) return;
  if (a === 'del' && !confirm('Delete this suggestion?')) return;
  const r = await fetch('/api/suggestions/' + id, a === 'del' ? { method: 'DELETE', headers: H } : { method: 'POST', headers: H, body: JSON.stringify({ action: a }) });
  const j = await r.json(); $('msg').textContent = r.ok ? (a === 'apply' ? 'Added. Open the Map editor to fine-tune it.' : 'Updated.') : (j.error || 'Failed');
  if (r.ok) load();
};
load();
