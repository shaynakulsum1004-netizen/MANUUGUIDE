const H = require('./public/hours.js'), assert = require('assert');
// IST = UTC+5:30. 2026-12-14 is a Monday.
const at = (iso) => new Date(iso + '+05:30');
const t = (h, iso) => H.status(h, at(iso));
const WK = 'Mon-Fri 09:00-17:30';
assert.equal(t(WK, '2026-12-14T10:00:00').state, 'open');
assert.equal(t(WK, '2026-12-14T10:00:00').detail, 'Closes 5:30 PM');
assert.equal(t(WK, '2026-12-14T17:30:00').state, 'closed');
assert.equal(t(WK, '2026-12-14T17:45:00').detail, 'Opens tomorrow 9:00 AM');
assert.equal(t(WK, '2026-12-19T12:00:00').detail, 'Opens Mon 9:00 AM');       // Saturday
assert.equal(t(WK, '2026-12-14T07:00:00').detail, 'Opens today 9:00 AM');
assert.equal(t('Daily 00:00-24:00', '2026-12-15T03:00:00').label, 'Open 24 hours');
assert.equal(t('Tue,Fri 10:30-14:30', '2026-12-15T11:00:00').state, 'open');   // Tuesday
assert.equal(t('Tue,Fri 10:30-14:30', '2026-12-14T11:00:00').state, 'closed'); // Monday
assert.equal(t('Closed', '2026-12-14T11:00:00').state, 'closed');
assert.equal(t('', '2026-12-14T11:00:00').state, 'unknown');
const mess = 'Daily 07:30-09:30; Daily 12:30-14:30; Daily 19:30-21:30';
assert.equal(t(mess, '2026-12-14T10:00:00').detail, 'Opens today 12:30 PM');
assert.equal(t(mess, '2026-12-14T22:42:00').detail, 'Opens tomorrow 7:30 AM');
assert.equal(H.week(WK)[5].text, '—'.length && 'Closed');
assert.equal(H.week(WK)[0].text, '9:00 AM – 5:30 PM');
// server running in a different timezone must not matter
process.env.TZ = 'America/Los_Angeles';
assert.equal(t(WK, '2026-12-14T10:00:00').state, 'open');
console.log('hours tests passed');
