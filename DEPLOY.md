# Deploying MANUU UniGuide

You need: a GitHub account, a host that runs Node.js, and a persistent disk (so admin edits and visitor suggestions survive restarts).

## Environment variables (set these on the host, never commit .env)
| Name | Value |
|---|---|
| ADMIN_USER | admin |
| ADMIN_PASS_HASH | output of `node hash.js "YourPassword"` (the whole `$2a$12$...` line) |
| JWT_SECRET | output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| NODE_ENV | production |
| DATA_DIR | the persistent disk path, e.g. `/var/data` |

Do not set PORT; the host provides it. Build command: `npm install`. Start command: `npm start`.

## Render (simplest)
1. Put the project on GitHub (the .gitignore already keeps .env, node_modules and cache out).
2. render.com > New > Web Service > connect the repo. Runtime Node, build `npm install`, start `npm start`.
3. Choose a paid instance (persistent disks are not available on the free one), then Disks > Add Disk, mount path `/var/data`, 1 GB.
4. Add the environment variables above, with DATA_DIR=/var/data. Deploy.
5. Open `https://your-app.onrender.com`, then `/admin.html` to sign in. Optionally add your own domain in Settings > Custom Domains.

Free option: a free instance works but its disk is wiped on every restart/redeploy, so your admin edits and suggestions are lost and the site sleeps when idle. Fine for a demo only.

## After deploying
- Sign in, open the Map editor and match buildings to outlines (the host needs internet access, which it has).
- Test /suggest.html once, then check it in /admin-suggestions.html.
- Back up `data.json` and `suggestions.json` from the disk now and then.
- Share the public link; keep /admin.html private (it is not linked from anywhere except the home page footer "Staff login").

## Vercel (uses a free Upstash Redis database for saving)
Vercel has no permanent disk, so edits and suggestions are saved in Redis instead of files. The code switches automatically when the Redis keys exist.
1. Push the project to GitHub, then vercel.com > Add New > Project > import the repo. Framework preset: Other, build command empty.
2. Add the environment variables: ADMIN_USER, ADMIN_PASS_HASH, JWT_SECRET, NODE_ENV=production. (Do not set DATA_DIR.)
3. Deploy once. Then open the project's **Storage** tab (or the Marketplace), add **Upstash > Redis**, choose the free plan, and connect it to this project. Vercel adds the keys (KV_REST_API_URL / KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN) by itself.
4. Redeploy (Deployments > ... > Redeploy). Open /api/health, then sign in at /admin.html, send a test from /suggest.html and check it appears in Suggestions.
Notes: the first save copies the building data from the code into Redis; after that the database is the source of truth, so changes you make to data.json in GitHub no longer show up (use the admin panel). Login attempt limits are per server instance on Vercel, so use a long password.
