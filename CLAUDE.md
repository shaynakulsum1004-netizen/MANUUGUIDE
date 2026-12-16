# CLAUDE.md – design-system rules for Figma ↔ code (MANUU Campus Guide)

Small vanilla-JS web app. There is **no component framework, no bundler, no Tailwind, no Storybook**. Keep it that way: translate Figma output into plain HTML/CSS/ES modules, do not introduce React/Vue.

## 1. Design tokens
- Defined as CSS custom properties on `:root` in `public/style.css` (light) and `:root[data-theme="dark"]` (dark). Admin has its own small set in `public/admin.css`.
- Tokens: `--bg --cd (card) --tx --mu (muted) --ac/--ac2 (brand green) --ln (lines) --ok --no --na (status) --sc (soft surface) --glass --shadow --r (radius) --side --panel (layout widths)`.
- Typography: system stack `"Inter","Segoe UI",system-ui…` set on `:root`; no webfonts (CSP only allows `'self'`). Base size 15px. Headings 16–20px, bold, `letter-spacing:-.01em`.
- Spacing/radius are literal px values (4/6/8/10/12/14/18); radius token is `--r:14px`.
- **Category colours** (map pins, list icons, panel header) live in JS, not CSS: `CAT_COLOR` and `ROOF` in `public/scene.js`. They are passed to CSS via `style="--c:…"`. Add a new category in both maps plus an icon in `ICON` (`public/app.js`).
- No token transformation tool (no Style Dictionary). Map a Figma variable to the matching CSS variable by hand; if a new token is needed add it to **both** theme blocks.

```css
:root{--ac:#0b5d3b;--cd:#fff;--tx:#18241e}
:root[data-theme="dark"]{--ac:#4fb583;--cd:#17211c;--tx:#e8eeea}
```

## 2. Components
No component library. UI is template-string functions in `public/app.js` that return HTML, styled by class selectors in `public/style.css`:
- `drawList()` → `.item` rows, `drawChips()` → `.chip`, `renderPanel(b)` → slide-out `#panel` (`.ph` header, `.acts`, `.sec` sections, `.dir` route box, `.hrs` table, `.tag`, `.badge`, `.btn`, `.seg`).
- Always pass user/data strings through `esc()`. Events use delegation (`data-act`, `data-id`, `data-mode`), never inline handlers (CSP blocks them).
- 3D scene is a separate module: `public/scene.js` (`createCampus()` returns an API object). UI never touches three.js directly except through it.

## 3. Frameworks & build
- Frontend: vanilla ES modules loaded with `<script type="module" src="app.js">`; three.js r160 via an **import map** in `public/index.html` (`/vendor/build/three.module.js`, served from `node_modules/three` by Express).
- Because of the CSP, the import-map block is allowed by a SHA-256 hash computed in `server.js` from `map.html`. If you edit that `<script type="importmap">` block the hash updates automatically on restart; do not add other inline scripts.
- Backend: Node 18+, Express 4, helmet, express-rate-limit, bcryptjs + JWT (admin). No build step: `npm start`.

## 4. Assets
- No image/video assets. Imagery is streamed (Esri tiles → canvas → texture); icons are inline SVG paths; the logo is a CSS text glyph. If adding images put them in `public/assets/` and reference relatively; extend CSP `img-src` in `server.js` for any new external host.
- No CDN, no optimisation pipeline. OSM data is cached server-side in `cache/osm-campus.json`.

## 5. Icons
Inline SVG, 24×24 viewBox, single `<path>` filled with `currentColor`/`#fff`. Category icons are in the `ICON` map in `public/app.js` (keys = category names); toolbar icons are inline in `public/map.html`. Naming = category name. Prefer Material-style paths; do not add an icon font or package.

## 6. Styling approach
- One global stylesheet, flat class selectors (BEM-lite, short names: `.sec .row .k .tag`). No CSS modules / CSS-in-JS.
- Layout: full-viewport `#app` with absolutely-positioned layers (canvas, `#side` list, `#panel` details, `.tools`). Glass surfaces use `--glass` + `backdrop-filter`.
- **Responsive**: single breakpoint `@media(max-width:820px)` turns `#side` and `#panel` into bottom sheets (transform-based slide), trims the toolbar (`.hide-m`, `.only-m`), moves tools to top-right. Camera view offset is adjusted in `syncInsets()` (`app.js`) so the selected building stays visible beside/above the panel.
- Dark mode = `data-theme` attribute on `<html>`, toggled by the moon button (also drives the 3D day/night scene); initial value from `prefers-color-scheme` / localStorage.
- Respect `prefers-reduced-motion`. Keep contrast ≥ 4.5:1 and touch targets ≥ 40px.

## 7. Project structure
```
server.js            Express app, CSP, public API, admin API
lib/routing.js       OSRM proxy + fallback estimate
lib/footprints.js    Overpass fetch + disk cache
data.json            ALL content (buildings, timings, depts) – single source of truth
public/index.html    home/landing page (home.css, home.js)
public/map.html      3D map shell   public/style.css   tokens + map UI styles
public/app.js        UI state, list, panel, routing UI, geolocation
public/scene.js      three.js scene (buildings, shaders, camera, route ribbon, labels)
public/hours.js      opening-hours parser/status (UMD – shared by server and browser)
public/admin.*       staff details editor (login + form per building)
public/admin-map.*   satellite map editor (place/rotate/resize, link OSM outline)
setup.js hash.js test-hours.js
```
Feature pattern: data field in `data.json` → validate in `validB()` (`server.js`) → edit in `admin.js` → render in `renderPanel()` (`app.js`). Hours strings use the grammar documented in README; never hard-code open/closed.

## Figma → code checklist
1. Map colours/radii to existing CSS variables before adding new values.
2. Reuse `.btn .chip .badge .tag .sec` before writing new classes.
3. Build static markup as a template function in `app.js`; keep text escaped.
4. Check both themes and the ≤820px layout; verify with a screenshot.
