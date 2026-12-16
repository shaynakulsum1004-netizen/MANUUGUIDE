(async function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try {
    const { buildings } = await (await fetch('/api/buildings')).json();
    const open = buildings.filter(b => !b.unplaced && b.status.state === 'open');
    document.getElementById('live').innerHTML = open.length ? `<b>${open.length} places open right now</b> · ${buildings.length} buildings listed` : `Nothing is open right now · ${buildings.length} buildings listed`;
    const groups = [['Academic', '🎓 Schools & departments'], ['Admin', '🗂️ Offices & admin'], ['Stay', '🛏️ Hostels & guest house'], ['Health', '⚕️ Health centres'], ['Study', '📚 Library'], ['Food', '🍽️ Food & mess'], ['Facility', '⭐ Other facilities'], ['Landmark', '📍 Gates & landmarks'], ['Research', '🔬 Research centres']];
    document.getElementById('quick').innerHTML = groups.map(([c, l]) => {
      const list = buildings.filter(b => b.cat === c); if (!list.length) return '';
      const o = list.filter(b => b.status.state === 'open').length;
      return `<a href="map.html?cat=${encodeURIComponent(c)}"><span>${l}<br><small>${list.length} place${list.length > 1 ? 's' : ''}</small></span>${o ? `<span class="o">${o} open</span>` : ''}</a>`;
    }).join('');
  } catch { document.getElementById('live').textContent = 'Live timings are loading on the map.'; }
})();
