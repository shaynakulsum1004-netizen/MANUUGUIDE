// Opening-hours helpers shared by the server (require) and the browser (<script>/import).
// Format: "Mon-Fri 09:00-17:30; Sat 09:00-16:00", "Daily 00:00-24:00", "Tue,Fri 10:30-14:30", "Closed", "" (not listed)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Hours = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DN = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function days(spec) {
    if (/^daily$/i.test(spec)) return [0, 1, 2, 3, 4, 5, 6];
    const out = [];
    spec.toLowerCase().split(',').forEach(p => {
      const [a, b] = p.split('-').map(x => DN[x.trim().slice(0, 3)]);
      if (a === undefined) return;
      if (b === undefined) return out.push(a);
      for (let d = a, n = 0; n < 8; d = (d + 1) % 7, n++) { out.push(d); if (d === b) break; }
    });
    return out;
  }
  function parse(h) {
    return String(h || '').split(';').map(s => {
      const m = s.trim().match(/^(\S+)\s+(\d{1,2}):(\d\d)-(\d{1,2}):(\d\d)$/);
      return m ? { d: days(m[1]), s: +m[2] * 60 + +m[3], e: +m[4] * 60 + +m[5] } : null;
    }).filter(Boolean);
  }
  const isClosed = h => /^closed/i.test(String(h || '').trim());
  const isBlank = h => !String(h || '').trim();

  function istNow(date) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date || new Date());
    const g = t => parts.find(p => p.type === t).value;
    return { day: SHORT.findIndex(x => x.toLowerCase() === g('weekday').toLowerCase()), min: +g('hour') * 60 + +g('minute') };
  }
  function fmt(m) {
    if (m >= 1440) m -= 1440;
    const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'PM' : 'AM', h12 = h % 12 || 12;
    return h12 + ':' + String(mm).padStart(2, '0') + ' ' + ap;
  }
  function windowsOn(ws, d) { return ws.filter(w => w.d.includes(d)).sort((a, b) => a.s - b.s); }

  // → { state: 'open'|'closed'|'unknown', label, detail }
  function status(hours, date) {
    if (isBlank(hours)) return { state: 'unknown', label: 'Hours not listed', detail: 'Please confirm locally' };
    if (isClosed(hours)) return { state: 'closed', label: 'Closed', detail: 'Not operating' };
    const ws = parse(hours);
    if (!ws.length) return { state: 'unknown', label: 'Hours not listed', detail: '' };
    const { day, min } = istNow(date);
    if (ws.every(w => w.s === 0 && w.e >= 1440) && ws.some(w => w.d.length === 7)) return { state: 'open', label: 'Open 24 hours', detail: 'Every day' };
    const cur = windowsOn(ws, day).find(w => min >= w.s && min < w.e);
    if (cur) {
      let end = cur.e, d = day;
      // follow windows that continue past midnight
      for (let i = 0; i < 7 && end >= 1440; i++) { d = (d + 1) % 7; const nx = windowsOn(ws, d).find(w => w.s === 0); if (!nx) { break; } end = nx.e + 1440 * (i + 1); }
      return { state: 'open', label: 'Open now', detail: end >= 1440 * 7 ? 'Open 24 hours' : 'Closes ' + fmt(end) };
    }
    for (let i = 0; i < 8; i++) {
      const d = (day + i) % 7;
      const nx = windowsOn(ws, d).find(w => (i > 0 || w.s > min));
      if (nx) {
        const when = i === 0 ? 'today' : i === 1 ? 'tomorrow' : SHORT[d];
        return { state: 'closed', label: 'Closed now', detail: 'Opens ' + when + ' ' + fmt(nx.s) };
      }
    }
    return { state: 'closed', label: 'Closed', detail: '' };
  }
  // → [{ day:0..6, name, text }] Monday first
  function week(hours) {
    const ws = parse(hours), closed = isClosed(hours), blank = isBlank(hours);
    return [1, 2, 3, 4, 5, 6, 0].map(d => {
      const w = windowsOn(ws, d);
      let text = blank ? 'Not listed' : closed || !w.length ? 'Closed' :
        w.length === 1 && w[0].s === 0 && w[0].e >= 1440 ? 'Open 24 hours' : w.map(x => fmt(x.s) + ' – ' + fmt(x.e)).join(', ');
      return { day: d, name: NAMES[d], text };
    });
  }
  return { parse, status, week, istNow, fmt, NAMES };
});
