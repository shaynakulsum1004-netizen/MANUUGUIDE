# Admin guide – managing the MANUU Campus Guide

## Where things are
| Page | Address (local) | Who |
|---|---|---|
| Home page | `http://localhost:3000/` | everyone |
| 3D campus map | `http://localhost:3000/map.html` | everyone |
| Details editor | `http://localhost:3000/admin.html` | staff (login) |
| Map editor | `http://localhost:3000/admin-map.html` | staff (login) |

The home page footer also has a small "Staff login" link.

## First-time setup
1. `npm install`
2. `npm run setup`  → prints the admin username (`admin`) and a random password **once**. Save it.
3. `npm start`, then open `/admin.html` and sign in.
(Wrong password 5 times locks login for 15 minutes; restart the server to clear it. Sessions last 2 hours.)

## Everyday jobs
**Change timings, phone, email, notes** → Details editor. Edit the card → **Save changes**. Live immediately.
- Hours format: `Mon-Fri 09:00-17:30; Sat 09:00-13:00` · `Daily 00:00-24:00` · `Tue,Fri 10:30-14:30` · `Closed` · blank = "not listed". India time.
- Several services in one building (e.g. library reading room vs desk): fill **Timing sections**, one per line: `Circulation desk | Mon-Fri 09:00-17:30`.
- Departments / "Also here": one per line (these become searchable).

**Place a building exactly where it is** → Map editor.
1. Pick the building on the left (those marked *needs placing* are first).
2. Click its roof on the satellite map.
3. Drag the box, then adjust **Rotation / Width / Depth** until it covers the roof (arrow keys nudge 1 m, Shift = 5 m, Q/E rotate).
4. Best accuracy: **Pick real outline** and click the yellow outline of that building. The 3D map then uses its real shape.
5. **Save all changes**.
Yellow outlines come from OpenStreetMap, downloaded by the server on first use (needs internet) and cached for 30 days in `cache/osm-campus.json`. Delete that file to force a refresh.

**Add a building** (girls' hostel, mosque, bank…) → Details editor → **+ Add building**, fill name/category/timings → **Save changes** → open Map editor and place it. Until placed it is listed on the site with "location not set" and has no pin or directions.

**Remove a building from the map but keep its info** → Map editor → *Remove from map*.
**Delete completely** → Details editor → *Delete building*.

## Buildings currently waiting to be placed
Boys Hostel 1, 2, 4 · Girls Hostel 1, 2 · Auditorium · Seminar Hall · Gym · Bank/ATM · Post Office · Store. Their real names and positions were not available from public pages; confirm them on campus before publishing.

## Backups
Every save keeps the previous version as `data.json.bak`. Copy `data.json` to back up everything.

## Putting it online
Set `NODE_ENV=production`, serve over HTTPS (a reverse proxy such as Nginx/Caddy, or a host like Render/Railway), and keep `.env` private. Do not publish the admin password.

## Suggestions from visitors (new)
Anyone can open `/suggest.html` (linked from the home page and the map) and send a missing place, a correction or feedback, optionally with coordinates (pasted from Google Maps or taken from their phone's location). Nothing changes on the map until you review it:
1. Sign in at `/admin.html`, then open **💬 Suggestions** (`/admin-suggestions.html`).
2. **Check on Google Maps** opens the suggested coordinates. **Add to map** creates the building (placed if coordinates were given); **Apply new pin** moves an existing building. Then fine-tune it in the Map editor.
3. **Mark done / Reject / Delete** to tidy the list. Limits: 6 suggestions per hour per visitor, hidden spam trap field, everything is escaped, only you can read the list (`suggestions.json`, kept out of git).

## Names and coordinates
`gname` ("Exact name on Google Maps") is shown in the building panel and the Directory page (`/directory.html`) and is searchable. Fill it in for any building whose Google listing name differs from ours. `node fix-coords.js` re-computes every pin from its plus code (about 3 m accuracy).
