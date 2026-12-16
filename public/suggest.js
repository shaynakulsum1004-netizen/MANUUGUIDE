const $ = id => document.getElementById(id);
const show = (el, t, bad) => { el.textContent = t; el.hidden = false; el.classList.toggle('bad', !!bad); };
function sync() {
  const t = $('type').value;
  $('bl').hidden = t === 'new'; $('nl').hidden = t !== 'new'; $('rl').hidden = t !== 'review';
}
$('type').onchange = sync;
function parseCoords(s) {
  s = s.trim(); if (!s) return null;
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
  return m ? { lat: +m[1], lng: +m[2] } : false;
}
$('here').onclick = () => {
  if (!navigator.geolocation) return show($('cmsg'), 'Location is not supported in this browser.', true);
  navigator.geolocation.getCurrentPosition(p => { $('coords').value = p.coords.latitude.toFixed(6) + ', ' + p.coords.longitude.toFixed(6); show($('cmsg'), 'Location added (accuracy about ' + Math.round(p.coords.accuracy) + ' m). Stand next to the building for best results.'); },
    () => show($('cmsg'), 'Could not get your location. Paste the coordinates instead.', true), { enableHighAccuracy: true, timeout: 15000 });
};
$('f').onsubmit = async e => {
  e.preventDefault();
  const c = parseCoords($('coords').value);
  if (c === false) return show($('out'), 'Coordinates look wrong. Use the format 17.425000, 78.364100.', true);
  const body = { type: $('type').value, building: $('building').value, name: $('name').value, details: $('details').value, contact: $('contact').value, rating: $('rating').value, website: $('website').value, ...(c || {}) };
  $('go').disabled = true;
  try {
    const r = await fetch('/api/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Could not send.');
    $('f').reset(); sync(); show($('out'), 'Thank you. Your message was sent to the campus administrator.');
  } catch (err) { show($('out'), err.message, true); }
  $('go').disabled = false;
};
(async () => {
  try {
    const { buildings } = await (await fetch('/api/buildings')).json();
    $('building').innerHTML = buildings.slice().sort((a, b) => a.name.localeCompare(b.name)).map(b => `<option value="${b.id}">${b.name.replace(/[&<>"]/g, '')}</option>`).join('');
  } catch { /* list stays empty */ }
  sync();
})();
