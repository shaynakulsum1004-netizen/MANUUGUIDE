const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let all = [];
function draw() {
  const q = document.getElementById('q').value.toLowerCase().trim(), o = document.getElementById('o').checked;
  const list = all.filter(b => (!o || b.status.state === 'open') && (!q || [b.name, b.gname, b.short, b.school, b.dean, b.note, ...(b.depts || []), ...(b.tenants || [])].join(' ').toLowerCase().includes(q)));
  document.getElementById('rows').innerHTML = list.map(b => `<tr><td><b>${esc(b.name)}</b>${b.gname && b.gname !== b.name ? `<small>Google Maps: ${esc(b.gname)}</small>` : ''}<small>${esc(b.school || b.cat)}</small></td>
    <td><span class="pill ${b.status.state === 'open' ? 'open' : ''}">${esc(b.status.label || b.status.state)}</span><small>${esc(b.hours || 'Not listed')}</small></td>
    <td class="hm">${esc(b.phone || '')}${b.email ? `<small>${esc(b.email)}</small>` : ''}</td>
    <td>${b.unplaced ? '<small>Location not set</small>' : `<a href="map.html#b=${encodeURIComponent(b.id)}">Show on map</a>`}</td></tr>`).join('') || '<tr><td colspan="4">No matching places.</td></tr>';
}
fetch('/api/buildings').then(r => r.json()).then(d => { all = d.buildings; draw(); });
document.getElementById('q').oninput = draw; document.getElementById('o').onchange = draw;
