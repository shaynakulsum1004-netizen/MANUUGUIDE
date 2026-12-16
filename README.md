# MANUU Campus Guide (3D)

Interactive 3D map of Maulana Azad National Urdu University: click any building to slide out its details, live open/closed status, weekly timings, departments, contacts and a route from your current location.

## Run
```
npm install
npm run setup     # optional: creates .env with an admin login (printed once)
npm start         # http://localhost:3000   (map: /map.html · admin: /admin.html · map editor: /admin-map.html)
```
Requires Node 18+. The public guide works without `.env`; only the admin editor needs it.

## What it uses (all free, no API keys)
| Need | Source |
|---|---|
| Ground imagery | Esri World Imagery tiles, loaded in the browser |
| Real building outlines | OpenStreetMap via Overpass, fetched once by the server and cached in `cache/` (30 days) |
| Walking / driving routes | routing.openstreetmap.de (OSRM), proxied and cached by `/api/route` |
| 3D engine | three.js, served from `node_modules` at `/vendor` |

If any service is unreachable the app degrades gracefully: simplified ground, generic building volumes, or a straight-line route estimate (clearly labelled).

## Editing data
See **ADMIN_GUIDE.md** for the full walkthrough (placing buildings, adding hostels, backups).

Use `/admin.html`, or edit `data.json`. Hours format: `Mon-Fri 09:00-17:30; Sat 09:00-13:00`, `Daily 00:00-24:00`, `Tue,Fri 10:30-14:30`, `Closed`, or blank for "not listed". Times are India time regardless of the visitor's timezone. Public holidays are not modelled.

## API
`GET /api/buildings[?q=&cat=&open=1]` · `GET /api/buildings/:id` · `GET /api/route?from=lat,lng&to=lat,lng&mode=foot|car` · `GET /api/footprints` · `GET /api/health` · admin: `POST /api/login`, `PUT /api/data`.

## Tests
`npm test` (opening-hours logic, including timezone independence).
