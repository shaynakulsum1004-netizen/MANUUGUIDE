// One-off helper: sets every building's lat/lng from its Google plus code (about 3 m precision instead of the
// 4-decimal numbers in the PDF, which can be ~10-20 m off). Usage: node fix-coords.js  (safe to run again)
const fs = require('fs'), A = '23456789CFGHJMPQRVWX', PRE = '7J9W'; // PRE = first 4 characters of the global code for Hyderabad
const dec = code => { const c = PRE + code.replace('+', ''); let la = -90, lo = -180, r = 20;
  for (let i = 0; i < 10; i += 2) { r = 20 / 20 ** (i / 2); la += A.indexOf(c[i]) * r; lo += A.indexOf(c[i + 1]) * r; }
  let a = r, b = r; for (const ch of c.slice(10)) { a /= 5; b /= 4; la += Math.floor(A.indexOf(ch) / 4) * a; lo += (A.indexOf(ch) % 4) * b; }
  return [la + a / 2, lo + b / 2]; };
const d = JSON.parse(fs.readFileSync('data.json', 'utf8'));
d.buildings.forEach(b => { if (!b.plus) return; const [la, lo] = dec(b.plus); b.lat = +la.toFixed(6); b.lng = +lo.toFixed(6); });
fs.writeFileSync('data.json', JSON.stringify(d, null, 1)); console.log('updated', d.buildings.filter(b => b.plus).length, 'buildings');
