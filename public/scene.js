import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const D2R = Math.PI / 180;
export const CAT_COLOR = { Academic: '#0e8a5f', Admin: '#5b6b8c', Study: '#1f78a8', Health: '#d2493d', Food: '#e0922a', Landmark: '#7b55b8', Stay: '#a47a3e', Research: '#2d9c9c', Facility: '#b0568a' };
const ROOF = { Academic: '#6f9b86', Admin: '#7d879c', Study: '#6e98b0', Health: '#c98a84', Food: '#cba070', Landmark: '#9985bd', Stay: '#b09a78', Research: '#78a8a8', Facility: '#c58aac' };

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createCampus(canvas, labelsEl, cfg) {
  const M_LAT = 110574, M_LNG = 111320 * Math.cos(cfg.lat0 * D2R);
  const toXZ = (lat, lng) => [(lng - cfg.lng0) * M_LNG, -(lat - cfg.lat0) * M_LAT];
  const toLL = (x, z) => [cfg.lat0 - z / M_LAT, cfg.lng0 + x / M_LNG];
  const EXTENT = 430;

  // ---------- renderer / scene / camera ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 2, 9000);
  camera.position.set(-260, 300, 330);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.screenSpacePanning = false;
  controls.minDistance = 35; controls.maxDistance = 950;
  controls.maxPolarAngle = 1.38; controls.minPolarAngle = 0.12;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.zoomToCursor = true;
  controls.target.set(0, 0, 0);
  controls.addEventListener('change', () => {
    const t = controls.target, k = Math.max(Math.abs(t.x), Math.abs(t.z)) / EXTENT;
    if (k > 1) { const dx = t.x / k - t.x, dz = t.z / k - t.z; t.x += dx; t.z += dz; camera.position.x += dx; camera.position.z += dz; }
  });
  controls.addEventListener('start', () => { tween = null; });

  // ---------- themes ----------
  const nightU = { value: 0 };
  const themes = {
    day: { top: new THREE.Color('#4f93d8'), hor: new THREE.Color('#e3edf4'), sun: new THREE.Color('#fff1da'), sunI: 3.0, hemiI: 1.05, hemiSky: new THREE.Color('#cfe4ff'), hemiGnd: new THREE.Color('#8a8a6a'), ground: new THREE.Color('#ffffff'), exp: 0.95, night: 0 },
    night: { top: new THREE.Color('#050a1c'), hor: new THREE.Color('#1c2a44'), sun: new THREE.Color('#8fa8ff'), sunI: 0.7, hemiI: 0.42, hemiSky: new THREE.Color('#34456e'), hemiGnd: new THREE.Color('#10141f'), ground: new THREE.Color('#566486'), exp: 1.0, night: 1 }
  };
  const cur = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGnd: new THREE.Color(), ground: new THREE.Color(), sunI: 3, hemiI: 1, exp: 1, night: 0 };
  let themeFrom = null, themeTo = themes.day, themeT = 1, isNight = false;

  const skyU = { top: { value: cur.top }, hor: { value: cur.hor }, sunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() }, sunCol: { value: cur.sun }, night: nightU };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top, hor, sunDir, sunCol; uniform float night;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){ float t = pow(clamp(vP.y,0.,1.), .55); vec3 c = mix(hor, top, t);
        float s = max(dot(normalize(vP), sunDir), 0.); c += sunCol * (pow(s, 600.)*2.0 + pow(s, 8.)*.18) * (1.-night*.6);
        vec2 q = floor(vP.xz/ max(.02, vP.y+1.2) * 220.); c += night * step(.9965, h(q)) * vec3(.9) * smoothstep(.05,.3,vP.y);
        gl_FragColor = vec4(c, 1.); }`
  }));
  scene.add(sky);
  scene.fog = new THREE.Fog(0xffffff, 700, 3200);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(220, 320, 160);
  sun.castShadow = true;
  const big = renderer.capabilities.maxTextureSize >= 8192;
  sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
  Object.assign(sun.shadow.camera, { left: -330, right: 330, top: 330, bottom: -330, near: 10, far: 1100 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(hemi, sun, sun.target);
  skyU.sunDir.value.copy(sun.position).normalize();

  function setThemeNow(t) {
    cur.top.copy(t.top); cur.hor.copy(t.hor); cur.sun.copy(t.sun); cur.hemiSky.copy(t.hemiSky); cur.hemiGnd.copy(t.hemiGnd); cur.ground.copy(t.ground);
    cur.sunI = t.sunI; cur.hemiI = t.hemiI; cur.exp = t.exp; cur.night = t.night; applyTheme();
  }
  function applyTheme() {
    sun.color.copy(cur.sun); sun.intensity = cur.sunI; hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGnd); hemi.intensity = cur.hemiI;
    renderer.toneMappingExposure = cur.exp; nightU.value = cur.night; scene.fog.color.copy(cur.hor);
    groundMat.color.copy(cur.ground);
    baseGround.material.color.set(0x8e9c7c).lerp(new THREE.Color(0x0e1424), cur.night);
  }

  // ---------- ground ----------
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ color: 0x8e9c7c }));
  baseGround.rotation.x = -Math.PI / 2; baseGround.position.y = -0.6; scene.add(baseGround);
  const grassTex = (() => { // procedural fallback surface
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#b9c9a3'; g.fillRect(0, 0, 512, 512);
    const r = rng(7); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${90 + r() * 60},${130 + r() * 50},${70 + r() * 40},.18)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 5, 2 + r() * 5); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  groundMat.map = grassTex;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(EXTENT * 2.4, EXTENT * 2.4), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  setThemeNow(themes.day);

  let imageryState = 'loading';
  async function loadImagery(onState) {
    const z = 18, n = 2 ** z, R = EXTENT + 20;
    const tx = lng => (lng + 180) / 360 * n, ty = lat => { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; };
    const lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / D2R, lng = x => x / n * 360 - 180;
    const [latN, lngW] = toLL(-R, -R), [latS, lngE] = toLL(R, R);
    const x0 = Math.floor(tx(lngW)), x1 = Math.floor(tx(lngE)), y0 = Math.floor(ty(latN)), y1 = Math.floor(ty(latS));
    const cv = document.createElement('canvas'); cv.width = (x1 - x0 + 1) * 256; cv.height = (y1 - y0 + 1) * 256;
    const g = cv.getContext('2d'); g.fillStyle = '#b9c9a3'; g.fillRect(0, 0, cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const [nwx, nwz] = toXZ(lat(y0), lng(x0)), [sex, sez] = toXZ(lat(y1 + 1), lng(x1 + 1));
    let ok = 0, tried = 0, swapped = false;
    const jobs = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(new Promise(res => {
      const img = new Image(); img.crossOrigin = 'anonymous'; tried++;
      const to = setTimeout(() => { img.src = ''; res(); }, 15000);
      img.onload = () => { clearTimeout(to); g.drawImage(img, (x - x0) * 256, (y - y0) * 256); ok++; tex.needsUpdate = true; if (!swapped) { swapped = true; ground.geometry.dispose(); ground.geometry = new THREE.PlaneGeometry(sex - nwx, sez - nwz); ground.position.set((nwx + sex) / 2, 0, (nwz + sez) / 2); groundMat.map = tex; groundMat.needsUpdate = true; } res(); };
      img.onerror = () => { clearTimeout(to); res(); };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    }));
    await Promise.all(jobs);
    imageryState = ok > tried * 0.5 ? 'satellite' : ok > 0 ? 'partial' : 'none';
    roadsGroup.visible = imageryState === 'none';
    onState && onState(imageryState, ok, tried);
  }

  // ---------- materials ----------
  function wallMaterial(wallHex, roofHex, accentHex) {
    const m = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.85, metalness: 0 });
    const u = { uRoof: { value: new THREE.Color(roofHex) }, uAccent: { value: new THREE.Color(accentHex) }, uSel: { value: 0 }, uHover: { value: 0 } };
    m.userData.u = u;
    m.customProgramCacheKey = () => 'campus-wall';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, { uNight: nightU });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform vec3 uRoof, uAccent; uniform float uSel, uHover, uNight;
        float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 n = normalize(vWN);
          if (n.y > 0.6) { diffuseColor.rgb = mix(diffuseColor.rgb, uRoof, 0.9) * (0.93 + 0.07*hash21(floor(vWP.xz*0.8))); roughnessFactor = 0.95; }
          else if (abs(n.y) < 0.5 && vWP.y > 0.15) {
            bool xs = abs(n.x) > abs(n.z);
            float hz = xs ? vWP.z : vWP.x;
            vec2 g = vec2(hz/3.1, vWP.y/3.5); vec2 c = floor(g); vec2 f = fract(g);
            float win = step(.2,f.x)*step(f.x,.8)*step(.3,f.y)*step(f.y,.8);
            vec2 id = c + vec2(xs ? floor(vWP.x) : 0., xs ? 0. : floor(vWP.z)) * 7.3;
            float lit = step(.58, hash21(id));
            vec3 glass = mix(vec3(.09,.15,.21), vec3(.34,.46,.56), f.y*.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
            roughnessFactor = mix(roughnessFactor, .14, win); metalnessFactor = mix(metalnessFactor, .45, win);
            diffuseColor.rgb *= 1.0 - .13*step(f.y,.09);
            totalEmissiveRadiance += win*lit*uNight*vec3(1.,.78,.45)*1.5;
          }
          totalEmissiveRadiance += uAccent*(uSel*.22 + uHover*.12); }`);
    };
    return m;
  }
  const plain = (hex, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: hex, roughness: r, metalness: m });

  // ---------- building groups ----------
  const world = new THREE.Group(); scene.add(world);
  const roadsGroup = new THREE.Group(); scene.add(roadsGroup);
  const treesGroup = new THREE.Group(); scene.add(treesGroup);
  const osmMat = wallMaterial(0xe2dccf, 0xb9b3a6, 0xffffff);
  const items = new Map(); // id -> { b, group, meshes, mat, pos, h, label }
  let osmMesh = null, osmDone = false;

  function polyArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function pip(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; } return c; }
  function distToRing(r, x, z) { let best = 1e9; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l; t = Math.max(0, Math.min(1, t)); best = Math.min(best, Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz))); } return best; }
  function extrude(ring, h) {
    const sh = new THREE.Shape(ring.map(p => new THREE.Vector2(p[0], -p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); return g;
  }
  function centroid(r) { let x = 0, z = 0; r.forEach(p => { x += p[0]; z += p[1]; }); return [x / r.length, z / r.length]; }

  function buildListed(b) {
    const [x, z] = toXZ(b.lat, b.lng);
    const accent = CAT_COLOR[b.cat] || '#0e8a5f';
    const mat = wallMaterial(b.cat === 'Stay' ? 0xe9dcc4 : 0xece6da, ROOF[b.cat] || '#8aa', accent);
    const group = new THREE.Group(); group.position.set(0, 0, 0); world.add(group);
    const floors = b.floors || 2, h = b.kind === 'gate' ? 9 : floors * 3.5 + 0.4;
    const it = { b, group, mat, pos: new THREE.Vector3(x, h, z), h, meshes: [], radius: Math.max(...(b.size || [24, 16])) / 2, accent };
    if (b.kind === 'gate') {
      const [w] = b.size, stone = plain(0xe8dcc0, .8), dome = plain(0x1d7a5a, .45, .1);
      [-1, 1].forEach(s => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), mat); p.position.set(x + s * w / 2, 5, z); group.add(p); it.meshes.push(p);
        const top = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome); top.position.set(x + s * w / 2, 10, z); group.add(top);
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 2.4), plain(0xd6b04a, .3, .8)); fin.position.set(x + s * w / 2, 13, z); group.add(fin);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 4, 2.4, 3.2), stone); beam.position.set(x, 9.2, z); group.add(beam); it.meshes.push(beam);
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 - 2, w / 2 - 2, 3, 24, 1, false, 0, Math.PI), stone); arch.rotation.set(Math.PI / 2, 0, 0); arch.rotateZ(0); arch.position.set(x, 7.6, z); arch.scale.set(1, 1, .22); group.add(arch);
      it.pos.set(x, 14, z); it.h = 14; it.radius = w / 2 + 4;
      group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.id = b.id; } });
      return it;
    }
    it.mesh = null; it.footprint = null;
    items.set(b.id, it);
    it.makeBox = () => {
      const [w, d] = b.size || [28, 18];
      const geo = new THREE.BoxGeometry(w, h, d); geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, mat); m.position.set(x, 0, z); m.rotation.y = (b.rot || 0) * D2R; group.add(m); it.meshes.push(m);
      const par = new THREE.Mesh(new THREE.BoxGeometry(w + .6, .55, d + .6), plain(0xcfc8ba, .9)); par.position.set(x, h + .1, z); par.rotation.y = m.rotation.y; group.add(par);
      const unit = new THREE.Mesh(new THREE.BoxGeometry(w * .22, 1.6, d * .25), plain(0x9aa0a6, .6, .3)); unit.position.set(x + w * .22, h + 1, z - d * .1); unit.rotation.y = m.rotation.y; group.add(unit);
      const can = new THREE.Mesh(new THREE.BoxGeometry(Math.min(10, w * .35), .4, 4.5), plain(ROOF[b.cat] ? new THREE.Color(ROOF[b.cat]).multiplyScalar(.8).getHex() : 0x777777, .7)); can.position.set(x, 3.4, z + d / 2 + 2.2); can.rotation.y = m.rotation.y; group.add(can);
      [-1, 1].forEach(s => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 3.3, 8), plain(0xd9d2c4, .7)); c.position.set(x + s * Math.min(4.2, w * .15), 1.7, z + d / 2 + 4.1); group.add(c); });
      group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.id = b.id; } });
      it.edgesSrc = m;
    };
    it.makeBox();
    return it;
  }

  function replaceWithFootprint(it, ring) {
    it.group.clear(); it.meshes = [];
    const h = it.h, geo = extrude(ring, h);
    const m = new THREE.Mesh(geo, it.mat); m.castShadow = true; m.receiveShadow = true; m.userData.id = it.b.id;
    it.group.add(m); it.meshes.push(m); it.edgesSrc = m; it.footprint = ring;
    const c = centroid(ring); it.pos.set(c[0], h, c[1]);
    let r = 0; ring.forEach(p => { r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1])); }); it.radius = r;
  }

  // ---------- trees ----------
  function addTrees() {
    const r = rng(2024), spots = [];
    const near = (x, z, pad) => [...items.values()].some(it => Math.hypot(x - it.pos.x, z - it.pos.z) < it.radius + pad);
    items.forEach(it => { const n = 4 + Math.floor(r() * 4); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = it.radius + 9 + r() * 22, x = it.pos.x + Math.cos(a) * d, z = it.pos.z + Math.sin(a) * d; if (!near(x, z, 6) && Math.abs(x) < EXTENT && Math.abs(z) < EXTENT) spots.push([x, z]); } });
    const trunk = new THREE.CylinderGeometry(.35, .5, 3.2, 6); trunk.translate(0, 1.6, 0);
    const crown = new THREE.IcosahedronGeometry(1, 1); crown.translate(0, 0, 0);
    const tm = new THREE.InstancedMesh(trunk, plain(0x5a4630, 1), spots.length), cm = new THREE.InstancedMesh(crown, plain(0xffffff, .9), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    spots.forEach(([x, z], i) => {
      const s = 3.2 + r() * 2.6;
      m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1)); tm.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(x, 3.4 + s * .75, z), q, new THREE.Vector3(s, s * (.85 + r() * .3), s)); cm.setMatrixAt(i, m4);
      col.setHSL(.27 + r() * .08, .45 + r() * .2, .24 + r() * .12); cm.setColorAt(i, col);
    });
    [tm, cm].forEach(o => { o.castShadow = true; o.receiveShadow = true; treesGroup.add(o); });
  }

  // ---------- OSM footprints + roads ----------
  function ribbonGeo(pts, width, y, uvScale) {
    const pos = [], uv = [], idx = []; let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const nx = -dz * width / 2, nz = dx * width / 2;
      pos.push(p[0] + nx, y, p[1] + nz, p[0] - nx, y, p[1] - nz); uv.push(dist / uvScale, 0, dist / uvScale, 1);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function applyFootprints(data) {
    if (osmDone) return; osmDone = true;
    const rings = (data.buildings || []).map(f => ({ f, ring: f.ring.map(p => toXZ(p[0], p[1])) })).filter(o => o.ring.length > 3 && o.ring.some(p => Math.abs(p[0]) < EXTENT && Math.abs(p[1]) < EXTENT));
    const claimed = new Set(); let matched = 0;
    // match listed buildings to the footprint that contains (or is closest to) their pin
    const done = new Set(), cands = [];
    items.forEach(it => { if (!it.b.osm) return; const i = rings.findIndex(o => o.f.id === it.b.osm); if (i >= 0 && !claimed.has(i)) { claimed.add(i); done.add(it.b.id); replaceWithFootprint(it, rings[i].ring); matched++; } });
    items.forEach(it => { if (it.b.kind === 'gate') return; const [x, z] = [it.pos.x, it.pos.z]; rings.forEach((o, i) => { const inside = pip(o.ring, x, z), d = inside ? 0 : distToRing(o.ring, x, z); if (d <= 28) cands.push({ it, i, d, area: Math.abs(polyArea(o.ring)) }); }); });
    cands.sort((a, b) => a.d - b.d || b.area - a.area);
    cands.forEach(c => { if (done.has(c.it.b.id) || claimed.has(c.i)) return; const a = c.area; if (a < 40) return; done.add(c.it.b.id); claimed.add(c.i); replaceWithFootprint(c.it, rings[c.i].ring); matched++; });
    // everything else: neutral merged mass
    const geos = [];
    rings.forEach((o, i) => {
      if (claimed.has(i)) return;
      const a = Math.abs(polyArea(o.ring)); if (a < 12) return;
      const lv = o.f.levels, h = o.f.height || (lv ? lv * 3.3 + .6 : 5 + (a % 7));
      try { geos.push(extrude(o.ring, h)); } catch { /* skip malformed */ }
    });
    if (geos.length) { osmMesh = new THREE.Mesh(mergeGeometries(geos, false), osmMat); osmMesh.castShadow = true; osmMesh.receiveShadow = true; world.add(osmMesh); }
    // roads (only shown when satellite imagery is unavailable)
    const rm = new THREE.MeshBasicMaterial({ color: 0xf1eee4 }), rm2 = new THREE.MeshBasicMaterial({ color: 0xb4b9a8 });
    (data.roads || []).forEach(rd => {
      const pts = rd.pts.map(p => toXZ(p[0], p[1])); if (pts.length < 2) return;
      const w = /footway|path|steps|track|pedestrian/.test(rd.type) ? 2 : /service|residential|unclassified/.test(rd.type) ? 5 : 8;
      const a = new THREE.Mesh(ribbonGeo(pts, w + 1.4, .05, 10), rm2), b = new THREE.Mesh(ribbonGeo(pts, w, .08, 10), rm); roadsGroup.add(a, b);
    });
    roadsGroup.visible = imageryState === 'none';
    return { matched, total: items.size - 1, osm: rings.length };
  }

  // ---------- labels ----------
  const labelEls = new Map();
  function makeLabel(it) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'lbl'; el.dataset.id = it.b.id;
    el.innerHTML = `<i class="dot"></i><span></span>`; el.querySelector('span').textContent = it.b.short || it.b.name;
    el.style.setProperty('--c', CAT_COLOR[it.b.cat] || '#0e8a5f');
    el.addEventListener('click', e => { e.stopPropagation(); api.onPick && api.onPick(it.b.id); });
    el.addEventListener('pointerenter', () => setHover(it.b.id)); el.addEventListener('pointerleave', () => setHover(null));
    labelsEl.append(el); labelEls.set(it.b.id, { el, w: 0, h: 26 });
  }

  // ---------- selection / hover ----------
  const beacon = new THREE.Group(); beacon.visible = false; scene.add(beacon);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xe5483d, roughness: .35, metalness: .1, emissive: 0x551008 });
  const pin = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 24), pinMat); pin.rotation.x = Math.PI; pin.position.y = 3.5;
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 16), pinMat); pinHead.position.y = 9.3;
  const pinDot = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); pinDot.position.y = 9.3; pinDot.position.z = 0;
  const pinG = new THREE.Group(); pinG.add(pin, pinHead, pinDot); beacon.add(pinG);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xe5483d, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 64), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = .4; beacon.add(ring);
  let selId = null, hoverId = null, outline = null;
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();

  function setSel(id) {
    if (outline) { outline.parent && outline.parent.remove(outline); outline.geometry.dispose(); outline = null; }
    items.forEach((it, k) => { it.selTarget = k === id ? 1 : 0; });
    selId = id;
    if (!id || !items.has(id)) { beacon.visible = false; return; }
    const it = items.get(id);
    if (it.edgesSrc) {
      outline = new THREE.LineSegments(new THREE.EdgesGeometry(it.edgesSrc.geometry, 20), new THREE.LineBasicMaterial({ color: new THREE.Color(it.accent), transparent: true, opacity: .95 }));
      it.edgesSrc.add(outline);
    }
    beacon.visible = true; beacon.position.set(it.pos.x, it.h + 2.5, it.pos.z); ring.position.y = -it.h - 2.5 + .5; ring.userData.r = it.radius + 6;
    pinMat.color.set(it.accent); pinMat.emissive.set(it.accent).multiplyScalar(.25); ringMat.color.set(it.accent);
  }
  function setHover(id) { if (hoverId === id) return; hoverId = id; items.forEach((it, k) => { it.hovTarget = k === id ? 1 : 0; }); canvas.style.cursor = id ? 'pointer' : 'grab'; }

  // ---------- camera tween ----------
  let tween = null;
  function flyTo(target, dist, polar, azim, ms = 1300) {
    const off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off);
    tween = { t0: performance.now(), ms, fromT: controls.target.clone(), toT: target.clone(), fd: s.radius, td: dist, fp: s.phi, tp: polar ?? s.phi, fa: s.theta, ta: azim ?? s.theta };
    if (tween.ta !== undefined) { let d = tween.ta - tween.fa; d = Math.atan2(Math.sin(d), Math.cos(d)); tween.ta = tween.fa + d; }
  }
  function stepTween(now) {
    if (!tween) return; const k = Math.min(1, (now - tween.t0) / tween.ms), e = ease(k);
    controls.target.lerpVectors(tween.fromT, tween.toT, e);
    const sph = new THREE.Spherical(lerp(tween.fd, tween.td, e), lerp(tween.fp, tween.tp, e), lerp(tween.fa, tween.ta, e));
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
    if (k >= 1) tween = null;
  }

  // ---------- route + user marker ----------
  const routeG = new THREE.Group(); scene.add(routeG);
  const arrowTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#1a73e8'; g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(40, 14); g.lineTo(78, 32); g.lineTo(40, 50); g.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const routeMat = new THREE.MeshBasicMaterial({ map: arrowTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
  const routeCase = new THREE.MeshBasicMaterial({ color: 0x0b3c8a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: false });
  const startM = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), new THREE.MeshBasicMaterial({ color: 0x1a9c55 })); startM.visible = false; scene.add(startM);
  const userG = new THREE.Group(); userG.visible = false; scene.add(userG);
  const uDot = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .8, 32), new THREE.MeshBasicMaterial({ color: 0x1a73e8 })); uDot.position.y = 1;
  const uRing = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, .6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })); uRing.position.y = .8;
  const uAcc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x1a73e8, transparent: true, opacity: .13, depthWrite: false })); uAcc.rotation.x = -Math.PI / 2; uAcc.position.y = .5;
  userG.add(uAcc, uRing, uDot);

  function setRoute(coords, o = {}) {
    routeG.clear(); routeG.userData.len = 0;
    let pts = coords.map(c => toXZ(c[0], c[1]));
    // clip to the modelled area but keep continuity
    const inside = p => Math.abs(p[0]) <= EXTENT && Math.abs(p[1]) <= EXTENT;
    const clipped = []; let started = false;
    pts.forEach((p, i) => { if (inside(p) || (started && i + 1 < pts.length && inside(pts[i + 1]))) { clipped.push(p); started = true; } else if (!started && i + 1 < pts.length && inside(pts[i + 1])) { clipped.push(p); started = true; } });
    pts = clipped.length > 1 ? clipped : [];
    if (pts.length < 2) { startM.visible = false; return null; }
    const c1 = new THREE.Mesh(ribbonGeo(pts, 5.4, .55, 7), routeCase), c2 = new THREE.Mesh(ribbonGeo(pts, 3.8, .6, 7), routeMat);
    c1.renderOrder = 2; c2.renderOrder = 3; routeG.add(c1, c2);
    startM.visible = !!o.showStart; if (o.showStart) startM.position.set(pts[0][0], 2.6, pts[0][1]);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    return box;
  }
  function clearRoute() { routeG.clear(); startM.visible = false; }
  function setUser(lat, lng, acc) {
    if (lat == null) { userG.visible = false; return; }
    const [x, z] = toXZ(lat, lng); userG.visible = Math.abs(x) < EXTENT + 200 && Math.abs(z) < EXTENT + 200;
    userG.position.set(x, 0, z); const r = Math.max(8, Math.min(acc || 20, 120)); uAcc.scale.set(r, r, 1);
  }

  // ---------- picking ----------
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  function rayId(e) {
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects([...items.values()].flatMap(i => i.group.children.flatMap(c => c.isMesh ? [c] : [])), false)[0];
    return hit ? hit.object.userData.id : null;
  }
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const id = rayId(e); if (id) api.onPick && api.onPick(id); } down = null; });
  let hoverQueued = false;
  canvas.addEventListener('pointermove', e => { if (e.buttons || hoverQueued || e.pointerType === 'touch') return; hoverQueued = true; requestAnimationFrame(() => { hoverQueued = false; setHover(rayId(e)); }); });
  canvas.addEventListener('pointerleave', () => setHover(null));

  // ---------- resize / insets ----------
  let W = 1, H = 1, inset = { l: 0, r: 0, b: 0 }, offX = 0, offY = 0;
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); camera.aspect = W / H; applyOffset(true);
  }
  function applyOffset(force) {
    const tx = (inset.r - inset.l) / 2, ty = inset.b / 2;
    if (force) { offX = tx; offY = ty; }
    camera.setViewOffset(W, H, offX, offY, W, H); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas.parentElement);

  // ---------- loop ----------
  const clock = new THREE.Clock(); let t = 0;
  const v3 = new THREE.Vector3(); const placed = [];
  function updateLabels() {
    placed.length = 0;
    const order = [...items.values()].map(it => { const d = camera.position.distanceTo(it.pos); return { it, d }; }).sort((a, b) => (a.it.b.id === selId ? -1 : b.it.b.id === selId ? 1 : a.d - b.d));
    order.forEach(({ it, d }) => {
      const L = labelEls.get(it.b.id); if (!L) return;
      v3.copy(it.pos); v3.y += 3; v3.project(camera);
      const visible = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 && d < 1500;
      let show = visible;
      const x = (v3.x * .5 + .5) * W, y = (-v3.y * .5 + .5) * H;
      if (visible) {
        if (!L.w) { L.w = L.el.offsetWidth || 90; L.h = L.el.offsetHeight || 26; }
        const forced = it.b.id === selId || it.b.id === hoverId;
        const r = { x0: x - L.w / 2 - 4, x1: x + L.w / 2 + 4, y0: y - L.h - 4, y1: y + 4 };
        if (!forced && placed.some(p => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0)) show = false;
        else placed.push(r);
      }
      if (show) L.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      if (L.shown !== show) { L.shown = show; L.el.classList.toggle('off', !show); }
      L.el.classList.toggle('sel', it.b.id === selId);
    });
  }
  renderer.setAnimationLoop(() => {
    const dt = Math.min(.05, clock.getDelta()); t += dt; const now = performance.now();
    stepTween(now);
    // view offset easing
    const tx = (inset.r - inset.l) / 2, ty = inset.b / 2; if (Math.abs(tx - offX) > .3 || Math.abs(ty - offY) > .3) { offX += (tx - offX) * Math.min(1, dt * 9); offY += (ty - offY) * Math.min(1, dt * 9); applyOffset(false); }
    // theme
    if (themeFrom && themeT < 1) { themeT = Math.min(1, themeT + dt / .7); const e = ease(themeT), a = themeFrom, b = themeTo;
      cur.top.lerpColors(a.top, b.top, e); cur.hor.lerpColors(a.hor, b.hor, e); cur.sun.lerpColors(a.sun, b.sun, e); cur.hemiSky.lerpColors(a.hemiSky, b.hemiSky, e); cur.hemiGnd.lerpColors(a.hemiGnd, b.hemiGnd, e); cur.ground.lerpColors(a.ground, b.ground, e);
      cur.sunI = lerp(a.sunI, b.sunI, e); cur.hemiI = lerp(a.hemiI, b.hemiI, e); cur.exp = lerp(a.exp, b.exp, e); cur.night = lerp(a.night, b.night, e); applyTheme(); }
    items.forEach(it => { const u = it.mat.userData.u; if (!u) return; u.uSel.value = lerp(u.uSel.value, it.selTarget || 0, Math.min(1, dt * 8)); u.uHover.value = lerp(u.uHover.value, it.hovTarget || 0, Math.min(1, dt * 12)); });
    if (beacon.visible) { pinG.position.y = Math.sin(t * 2.4) * 1.1; const k = (t * .8) % 1, R = ring.userData.r || 20; ring.scale.set(R * (.35 + k * .65), R * (.35 + k * .65), 1); ringMat.opacity = .6 * (1 - k); }
    arrowTex.offset.x = -(t * .9) % 1;
    if (userG.visible) { const k = (t * .9) % 1; uRing.scale.setScalar(1 + .12 * Math.sin(t * 4)); }
    controls.update();
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
    updateLabels();
  });

  // ---------- public API ----------
  const api = {
    onPick: null,
    renderer, camera, controls, toXZ, toLL,
    setBuildings(list) {
      items.forEach(it => world.remove(it.group)); items.clear(); labelsEl.innerHTML = ''; labelEls.clear();
      list.filter(b => !b.unplaced).forEach(b => { const it = buildListed(b); items.set(b.id, it); makeLabel(it); });
      addTrees();
    },
    async loadFootprints(url) {
      try { const r = await fetch(url); const d = await r.json(); const s = applyFootprints(d); return { ...s, source: d.source }; }
      catch { return null; }
    },
    loadImagery,
    get imagery() { return imageryState; },
    select(id, { fly = true } = {}) {
      setSel(id);
      if (id && fly && items.has(id)) { const it = items.get(id); const dist = Math.max(120, it.radius * 4.2); flyTo(new THREE.Vector3(it.pos.x, it.h * .4, it.pos.z), dist, 0.92, undefined, 1300); }
    },
    flyToRoute(box) {
      const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2, ext = Math.max(box.maxX - box.minX, (box.maxZ - box.minZ)) + 70;
      const f = Math.tan(camera.fov * D2R / 2), asp = Math.min(1.6, camera.aspect);
      flyTo(new THREE.Vector3(cx, 0, cz), Math.max(130, Math.min(900, ext / (2 * f * Math.min(1, asp)) * 1.25)), 0.75, undefined, 1400);
    },
    setRoute, clearRoute, setUser,
    resetView() { flyTo(new THREE.Vector3(0, 0, 0), 620, 0.95, -0.7, 1400); },
    zoom(f) { const off = camera.position.clone().sub(controls.target), d = Math.max(controls.minDistance, Math.min(controls.maxDistance, off.length() * f)); flyTo(controls.target.clone(), d, undefined, undefined, 350); },
    rotate(rad) { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); flyTo(controls.target.clone(), s.radius, s.phi, s.theta + rad, 450); },
    tilt(rad) { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); flyTo(controls.target.clone(), s.radius, Math.max(.15, Math.min(1.36, s.phi + rad)), s.theta, 450); },
    get heading() { return Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); },
    northUp() { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); flyTo(controls.target.clone(), s.radius, s.phi, 0, 600); },
    setNight(n, instant) { isNight = !!n; themeFrom = { ...cloneTheme(cur) }; themeTo = n ? themes.night : themes.day; themeT = instant ? 1 : 0; if (instant) setThemeNow(themeTo); sun.position.set(n ? -180 : 220, n ? 260 : 320, n ? -120 : 160); skyU.sunDir.value.copy(sun.position).normalize(); },
    get night() { return isNight; },
    setInsets(l, r, b = 0) { inset = { l, r, b }; },
    onFrame: null,
    get stats() { return { buildings: items.size, osm: !!osmMesh, imagery: imageryState, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
    getItem: id => items.get(id)
  };
  function cloneTheme(c) { return { top: c.top.clone(), hor: c.hor.clone(), sun: c.sun.clone(), hemiSky: c.hemiSky.clone(), hemiGnd: c.hemiGnd.clone(), ground: c.ground.clone(), sunI: c.sunI, hemiI: c.hemiI, exp: c.exp, night: c.night }; }
  resize();
  controls.update();
  api.resetView();
  return api;
}
