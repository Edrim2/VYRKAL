(function () {
  // ---------- Superfícies (valores de teste, NÃO calibrados) ----------
  // vmax = velocidade de referência da superfície em km/h
  const SURF = {
    asfalto:  { nome: 'Asfalto',          cor: '#4a4e55', mu: 0.90, rr: 0.010, vmax: 120 },
    terra:    { nome: 'Terra compactada', cor: '#7b5530', mu: 0.70, rr: 0.030, vmax: 95 },
    cascalho: { nome: 'Cascalho',         cor: '#9a9180', mu: 0.60, rr: 0.040, vmax: 80 },
    areia:    { nome: 'Areia',            cor: '#c9a862', mu: 0.45, rr: 0.090, vmax: 50 },
    grama:    { nome: 'Grama',            cor: '#5f8a3a', mu: 0.65, rr: 0.035, vmax: 70 },
    lama:     { nome: 'Lama',             cor: '#3f2c1d', mu: 0.40, rr: 0.060, vmax: 45 },
    pedras:   { nome: 'Pedras',           cor: '#6a6e70', mu: 0.55, rr: 0.050, vmax: 55 },
  };
  const MUD_C = new THREE.Color('#3f2c1d');
  const MUD_MAX_RUT = 0.45;          // profundidade máxima do sulco (m)
  const G = 9.81;
  const TRUNKS  = ['#4a3425', '#5b4030', '#6b4c36', '#3f2e22'];
  const CROWNS  = ['#2f6b2a', '#3d7a32', '#4e8a3a', '#2c5e2e', '#5a8a3a'];
  const BLOSSOM = ['#ff9ac1', '#ffd0e4', '#ffffff', '#f7a8d0', '#e0689e'];
  const SHRUB_FLOWERS = ['#ff7eb6', '#fff3f8', '#ffd23f', '#d6336c', '#b28dff'];
  const GRASS = ['#6f9a40', '#86a84a', '#5a8035', '#7aa045'];

  // ---------- Ruído de Perlin 2D determinístico ----------
  const perm = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let seed = 1337;
    for (let i = 255; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const j = seed % (i + 1);
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (t, a, b) => a + (b - a) * t;
  const grad2 = (h, x, y) => ((h & 1) ? -x : x) + ((h & 2) ? -y : y);
  function perlin(x, y) {
    const xf = Math.floor(x), yf = Math.floor(y);
    const X = xf & 255, Y = yf & 255;
    const fx = x - xf, fy = y - yf;
    const u = fade(fx), v = fade(fy);
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1];
    const ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    return lerp(v,
      lerp(u, grad2(aa, fx, fy), grad2(ba, fx - 1, fy)),
      lerp(u, grad2(ab, fx, fy - 1), grad2(bb, fx - 1, fy - 1)));
  }
  const R = { s: 20260701 };
  function random() {
    R.s = (R.s + 0x6D2B79F5) | 0;
    let t = Math.imul(R.s ^ (R.s >>> 15), 1 | R.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rr = (a, b) => a + (b - a) * random();
  const pick = arr => arr[Math.floor(random() * arr.length)];
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------- Pista, estrada e zonas de lama (x, z em metros) ----------
  const OFF = 1000;
  const ROAD = { x0: -1000, x1: -120, hw: 12 };
  const WP = [[-120,0],[200,-180],[450,-520],[820,-380],[760,120],[380,380],[120,700],
              [-260,620],[-520,300],[-300,-80],[-640,-420],[-900,-700]];
  function spline(pts, n) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
      for (let s = 0; s < n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }
  const TRACK = spline(WP, 40);
  const CUM = [0];
  for (let i = 1; i < TRACK.length; i++)
    CUM.push(CUM[i - 1] + Math.hypot(TRACK[i][0] - TRACK[i - 1][0], TRACK[i][1] - TRACK[i - 1][1]));
  const TRACK_LEN = CUM[CUM.length - 1];
  function trackPos(s) {
    s = Math.min(Math.max(s, 0), TRACK_LEN);
    let i = 1;
    while (i < CUM.length - 1 && CUM[i] < s) i++;
    const a = TRACK[i - 1], b = TRACK[i];
    const seg = CUM[i] - CUM[i - 1];
    const t = seg > 0 ? (s - CUM[i - 1]) / seg : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  // Zonas de lama sobre a pista
  const MUD_ZONES = [0.2, 0.5, 0.78].map((f, k) => {
    const [x, z] = trackPos(f * TRACK_LEN);
    return { x, z, r: [60, 45, 70][k], seed: k * 37.1 };
  });

  // ---------- Altura do terreno: muitas elevações e cristas ----------
  function rawHeight(x, z) {
    // relevo de colinas em várias escalas
    let h = 0, a = 1, f = 0.0016, s = 0;
    for (let o = 0; o < 6; o++) {
      h += a * perlin(x * f + o * 17.3, z * f - o * 9.1);
      s += a; a *= 0.5; f *= 2.03;
    }
    h /= s;
    // cristas e montanhas (ridged noise)
    const r1 = 1 - Math.abs(perlin(x * 0.0007 + 50, z * 0.0007 - 30));
    const r2 = 1 - Math.abs(perlin(x * 0.0019 - 80, z * 0.0019 + 60));
    return h * 260 + r1 * r1 * r1 * 140 + r2 * r2 * 40 - 30;
  }
  for (const m of MUD_ZONES) m.floor = rawHeight(m.x, m.z) - 0.8;

  const GS = 8, GN = 250;                    // grade de distância à pista (8 m por célula)
  const TRACK_Y = TRACK.map(p => rawHeight(p[0], p[1]));
  const gridD = new Float32Array(GN * GN), gridH = new Float32Array(GN * GN);
  for (let gj = 0; gj < GN; gj++) for (let gi = 0; gi < GN; gi++) {
    const cx = -OFF + (gi + 0.5) * GS, cz = -OFF + (gj + 0.5) * GS;
    let best = Infinity, bh = 0;
    for (let k = 0; k < TRACK.length; k += 2) {
      const dx = TRACK[k][0] - cx, dz = TRACK[k][1] - cz, d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bh = TRACK_Y[k]; }
    }
    gridD[gj * GN + gi] = Math.sqrt(best);
    gridH[gj * GN + gi] = bh;
  }
  function cellIdx(x, z) {
    const gi = Math.min(GN - 1, Math.max(0, Math.floor((x + OFF) / GS)));
    const gj = Math.min(GN - 1, Math.max(0, Math.floor((z + OFF) / GS)));
    return gj * GN + gi;
  }
  function trackW(x, z) { return 1 - sstep(3, 10, gridD[cellIdx(x, z)]); }
  function onRoad(x, z) { return x >= ROAD.x0 && x <= ROAD.x1 && Math.abs(z) <= ROAD.hw; }

  function mudInfo(x, z) {
    let w = 0, floor = 0;
    for (const m of MUD_ZONES) {
      const d = Math.hypot(x - m.x, z - m.z) * (1 + 0.12 * perlin(x * 0.03 + m.seed, z * 0.03 - m.seed));
      const wi = 1 - sstep(m.r * 0.8, m.r, d);
      if (wi > w) { w = wi; floor = m.floor; }
    }
    return { w, floor };
  }

  // Altura base: a pista acompanha o relevo, a estrada e as poças são aplainadas
  function heightAt(x, z) {
    let r = rawHeight(x, z);
    const idx = cellIdx(x, z);
    const w = trackW(x, z);
    if (w > 0) r = r * (1 - w) + gridH[idx] * w;
    if (x >= ROAD.x0 - 30 && x <= ROAD.x1 + 30) {
      const wr = 1 - sstep(6, 26, Math.abs(z));
      if (wr > 0) r = r * (1 - wr) + rawHeight(x, 0) * wr;
    }
    const m = mudInfo(x, z);
    if (m.w > 0) r = r * (1 - m.w) + m.floor * m.w;
    return r;
  }
  function normalY(x, z) {
    const e = 1.5;
    const sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return 1 / Math.sqrt(1 + sx * sx + sz * sz);
  }
  function classify(x, z, ny) {
    if (onRoad(x, z)) return 'asfalto';
    if (mudInfo(x, z).w > 0.5) return 'lama';
    if (ny < 0.62) return 'pedras';
    if (trackW(x, z) > 0.5) return 'terra';
    const p = perlin(x * 0.0045 + 200, z * 0.0045 - 40);
    if (p > 0.25) return 'areia';
    if (p > 0.05) return 'terra';
    if (p > -0.12) return 'grama';
    return 'cascalho';
  }

  // ---------- Renderer, cena e luz ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  document.body.insertBefore(renderer.domElement, document.body.firstChild);
  const cv = renderer.domElement;

  const scene = new THREE.Scene();
  const SKY = 0xc2d2d8;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 800, 3200);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 6000);

  scene.add(new THREE.HemisphereLight(0xdde9f0, 0x3d4a2a, 1.0));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(500, 900, 350);
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1200, right: 1200, top: 1200, bottom: -1200, near: 10, far: 3000 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.5;

  const groundTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 185 + random() * 70;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();

  // ---------- Terreno deformável ----------
  const SEG = 256, STEP = (2 * OFF) / SEG, NV = (SEG + 1) * (SEG + 1);
  const baseY = new Float32Array(NV);
  const dep = new Float32Array(NV);
  const baseCol = new Float32Array(NV * 3);
  let terrainGeo, posAttr, colAttr;
  let terrainTouched = false, normalsStale = false, normalTimer = 0;

  const terrain = (() => {
    const pos = new Float32Array(NV * 3);
    const uv = new Float32Array(NV * 2);
    for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
      const v = j * (SEG + 1) + i;
      const x = -OFF + i * STEP, z = -OFF + j * STEP;
      const h = heightAt(x, z);
      baseY[v] = h;
      pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z;
      uv[v * 2] = x / 40; uv[v * 2 + 1] = z / 40;
    }
    const index = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const tmp = new THREE.Color();
    for (let v = 0; v < NV; v++) {
      const x = pos[v * 3], z = pos[v * 3 + 2];
      const cls = classify(x, z, nrm.getY(v));
      tmp.set(SURF[cls].cor);
      const k = 1 + perlin(x * 0.03 + 9, z * 0.03) * 0.25;
      baseCol[v * 3] = tmp.r * k; baseCol[v * 3 + 1] = tmp.g * k; baseCol[v * 3 + 2] = tmp.b * k;
    }
    const col = new Float32Array(baseCol);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    terrainGeo = geo;
    posAttr = geo.attributes.position;
    colAttr = geo.attributes.color;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, map: groundTex, roughness: 0.9, metalness: 0 }));
    mesh.receiveShadow = true; mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  })();

  function depAt(x, z) {
    const i = Math.min(SEG, Math.max(0, Math.round((x + OFF) / STEP)));
    const j = Math.min(SEG, Math.max(0, Math.round((z + OFF) / STEP)));
    return dep[j * (SEG + 1) + i];
  }
  function groundAt(x, z) { return heightAt(x, z) - depAt(x, z); }

  function deform(x, z, rate, dt, radius = 4.5) {
    const cx = Math.round((x + OFF) / STEP), cz = Math.round((z + OFF) / STEP);
    const Rn = Math.ceil(radius / STEP) + 1;
    for (let j = cz - Rn; j <= cz + Rn; j++) {
      if (j < 0 || j > SEG) continue;
      for (let i = cx - Rn; i <= cx + Rn; i++) {
        if (i < 0 || i > SEG) continue;
        const vx = -OFF + i * STEP, vz = -OFF + j * STEP;
        const d = Math.hypot(vx - x, vz - z);
        if (d > radius) continue;
        const v = j * (SEG + 1) + i;
        const w = 1 - d / radius;
        const nd = Math.min(MUD_MAX_RUT, Math.max(0, dep[v] + rate * w * dt));
        if (nd === dep[v]) continue;
        dep[v] = nd;
        posAttr.setY(v, baseY[v] - nd);
        const k = Math.min(1, nd / 0.3);
        colAttr.setXYZ(v,
          baseCol[v * 3] * (1 - k) + MUD_C.r * k,
          baseCol[v * 3 + 1] * (1 - k) + MUD_C.g * k,
          baseCol[v * 3 + 2] * (1 - k) + MUD_C.b * k);
        terrainTouched = true;
      }
    }
  }
  function syncTerrain(dt) {
    normalTimer += dt;
    if (terrainTouched) {
      posAttr.needsUpdate = true; colAttr.needsUpdate = true;
      terrainTouched = false; normalsStale = true;
    }
    if (normalsStale && normalTimer > 0.15) {
      terrainGeo.computeVertexNormals();
      normalsStale = false; normalTimer = 0;
    }
  }

  // ---------- Faixas (pista e estrada) ----------
  function ribbon(pts, hw, yOff, color) {
    const n = pts.length;
    const pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 3);
    const index = [];
    const tmp = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      const nx = -tz, nz = tx;
      const lx = p[0] + nx * hw, lz = p[1] + nz * hw;
      const rx = p[0] - nx * hw, rz = p[1] - nz * hw;
      pos.set([lx, heightAt(lx, lz) + yOff, lz], i * 6);
      pos.set([rx, heightAt(rx, rz) + yOff, rz], i * 6 + 3);
      col.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], i * 6);
      if (i < n - 1) {
        const a0 = i * 2, b0 = a0 + 1, c0 = a0 + 2, d0 = a0 + 3;
        index.push(a0, c0, b0, b0, c0, d0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function runsOutsideMud(pts) {
    const runs = []; let cur = [];
    for (const p of pts) {
      if (mudInfo(p[0], p[1]).w < 0.5) cur.push(p);
      else { if (cur.length > 1) runs.push(cur); cur = []; }
    }
    if (cur.length > 1) runs.push(cur);
    return runs;
  }
  const roadPts = [];
  for (let x = ROAD.x0; x <= ROAD.x1; x += 8) roadPts.push([x, 0]);
  ribbon(roadPts, ROAD.hw, 0.15, SURF.asfalto.cor);
  runsOutsideMud(TRACK).forEach(run => ribbon(run, 2.5, 0.05, '#6e4b2a'));

  // ---------- Checkpoints ----------
  WP.forEach((p, i) => {
    const y = heightAt(p[0], p[1]);
    const colr = i === 0 ? 0x2ecc71 : (i === WP.length - 1 ? 0xe74c3c : 0xffd23f);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.5, metalness: 0.4 }));
    pole.position.set(p[0], y + 5, p[1]); pole.castShadow = true;
    const flag = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.1),
      new THREE.MeshStandardMaterial({ color: colr, roughness: 0.6 }));
    flag.position.set(p[0] + 1.5, y + 9, p[1]); flag.castShadow = true;
    scene.add(pole, flag);
  });

  // ---------- Distribuição de objetos ----------
  function scatter(tries, maxN, accept) {
    const out = [];
    for (let t = 0; t < tries && out.length < maxN; t++) {
      const x = (random() * 2 - 1) * 980, z = (random() * 2 - 1) * 980;
      const h = heightAt(x, z), ny = normalY(x, z);
      const cls = classify(x, z, ny);
      if (accept(x, z, cls, h, ny)) out.push({ x, z, h, ny, rot: random() * Math.PI * 2 });
    }
    return out;
  }
  const notNearTrack = (x, z) => trackW(x, z) < 0.3 && !onRoad(x, z) && mudInfo(x, z).w < 0.2;
  const UP = new THREE.Vector3(0, 1, 0);

  function makeInstanced(geo, mat, items) {
    if (!items.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    const p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    items.forEach((it, i) => {
      if (it.quat) q.fromArray(it.quat);
      else q.setFromAxisAngle(UP, it.rot || 0);
      p.set(...it.pos); s.set(...it.scale);
      m.compose(p, q, s);
      im.setMatrixAt(i, m);
      if (it.color !== undefined) im.setColorAt(i, c.set(it.color));
    });
    im.castShadow = true; im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im);
    return im;
  }

  // ---------- Árvores reais (tronco cônico, galhos e copa volumosa) ----------
  const treeBuckets = { trunks: [], twigs: [], crowns: [], blossoms: [] };
  // Cria uma árvore. (tx, tz, th) = base do tronco. (cox, coz) = deslocamento da copa.
  function addTree(tx, tz, th, { H, trunkH, CR, cox = 0, coz = 0, blossom = false }) {
    const tr = 0.45 * (H / 15);
    treeBuckets.trunks.push({ pos: [tx, th, tz], scale: [tr, trunkH, tr], rot: random() * 6.28, color: pick(TRUNKS) });

    const ccx = tx + cox, ccz = tz + coz;
    const nBlobs = 10 + Math.floor(random() * 5);
    const crownCol = blossom ? pick(['#7fb24a', '#93bd55', '#6aa343']) : null;
    const blobs = [];
    for (let k = 0; k < nBlobs; k++) {
      const r = CR * rr(0.45, 0.65);
      const ang = random() * Math.PI * 2;
      const spread = CR * 0.7 * Math.sqrt(random());
      const bx = ccx + Math.cos(ang) * spread, bz = ccz + Math.sin(ang) * spread;
      // a folhagem nunca desce abaixo de ~4,3 m do chão (passagem livre para o piloto)
      const by = Math.max(th + 4.3 + r, th + trunkH + rr(-0.5, CR * 0.4));
      blobs.push([bx, by, bz, r]);
      treeBuckets.crowns.push({ pos: [bx, by, bz], scale: [r, r * 0.8, r], rot: random() * 6.28,
        color: crownCol || pick(CROWNS) });
      if (blossom) {
        const nb = 2 + Math.floor(random() * 3);
        for (let f = 0; f < nb; f++) {
          const phi = random() * Math.PI * 2, th2 = random() * Math.PI * 0.6;
          const fr = rr(0.6, 1.0);
          treeBuckets.blossoms.push({ pos: [bx + Math.sin(th2) * Math.cos(phi) * r * 0.95,
                                            by + Math.cos(th2) * r * 0.8,
                                            bz + Math.sin(th2) * Math.sin(phi) * r * 0.95],
            scale: [fr, fr, fr], color: pick(BLOSSOM) });
        }
      }
    }
    // galhos principais: do topo do tronco até algumas copas
    const topY = th + trunkH * 0.92;
    for (let g = 0; g < 3; g++) {
      const b = blobs[Math.floor(random() * blobs.length)];
      const sx = tx, sy = topY, sz = tz;
      const ex = b[0], ey = b[1] - b[3] * 0.3, ez = b[2];
      const dx = ex - sx, dy = ey - sy, dz = ez - sz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
      const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir);
      const th2 = 0.18 * tr / 0.45 + 0.05;
      treeBuckets.twigs.push({ pos: [sx, sy, sz], scale: [th2, len, th2], quat: [quat.x, quat.y, quat.z, quat.w], color: pick(TRUNKS) });
    }
  }

  // Florestas: árvores grandes em manchas
  const forestSpots = scatter(30000, 130, (x, z, c, h, ny) =>
    notNearTrack(x, z) && (c === 'grama' || c === 'terra') && h > -60 && ny > 0.8 &&
    perlin(x * 0.0045 + 500, z * 0.0045 - 200) > 0.0 && random() < 0.4);
  for (const t of forestSpots) {
    const H = rr(14, 22);
    const trunkH = H * rr(0.35, 0.5);
    addTree(t.x, t.z, t.h, { H, trunkH, CR: rr(4.5, 7), blossom: random() < 0.3 });
  }

  // Árvores à beira da pista: a copa invade a faixa, passando por cima do piloto
  const OVERHANG_N = 70;
  let placed = 0;
  for (let t = 0; t < 4000 && placed < OVERHANG_N; t++) {
    const k = Math.floor(random() * TRACK.length);
    const p = TRACK[k], a = TRACK[Math.max(k - 1, 0)], b = TRACK[Math.min(k + 1, TRACK.length - 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    const nx = -tz, nz = tx;
    const side = random() < 0.5 ? 1 : -1;
    const dTrunk = rr(7.5, 10);
    const x = p[0] + nx * side * dTrunk, z = p[1] + nz * side * dTrunk;
    if (onRoad(x, z) || mudInfo(x, z).w > 0.2) continue;
    const h = heightAt(x, z);
    if (normalY(x, z) < 0.8) continue;
    // copa deslocada em direção à pista, para que as folhas caiam sobre ela
    const reach = rr(2.5, 4.5);
    const CR = rr(6, 7.5);
    const H = rr(15, 19), trunkH = rr(6.5, 7.5);
    addTree(x, z, h, { H, trunkH, CR, cox: -nx * side * reach, coz: -nz * side * reach,
      blossom: random() < 0.25 });
    placed++;
  }

  makeInstanced(new THREE.CylinderGeometry(0.7, 1, 1, 9).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }), treeBuckets.trunks);
  makeInstanced(new THREE.CylinderGeometry(0.4, 0.8, 1, 6).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }), treeBuckets.twigs);
  makeInstanced(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: false }), treeBuckets.crowns);
  makeInstanced(new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshStandardMaterial({ roughness: 0.5 }), treeBuckets.blossoms);

  // Pedras
  const rockItems = scatter(20000, 900, (x, z, c, h, ny) =>
    notNearTrack(x, z) && (c === 'pedras' || (c !== 'lama' && random() < 0.07))
  ).map(t => {
    const s = rr(0.8, 4.5);
    return { pos: [t.x, t.h + s * 0.2, t.z], rot: t.rot,
      scale: [s * rr(0.8, 1.4), s * rr(0.5, 0.9), s * rr(0.8, 1.4)],
      color: pick(['#6a6e70', '#7d7f80', '#5b5f63']) };
  });
  makeInstanced(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), rockItems);

  // Arbustos com flores
  const shrubSpots = scatter(30000, 900, (x, z, c, h, ny) =>
    notNearTrack(x, z) && (c === 'grama' || c === 'terra') && ny > 0.7 && random() < 0.25);
  const shrubBlobs = [], shrubFlowers = [];
  for (const t of shrubSpots) {
    const r = rr(0.9, 1.6);
    shrubBlobs.push({ pos: [t.x, t.h + r * 0.4, t.z], rot: t.rot, scale: [r, r * 0.7, r], color: pick(CROWNS) });
    for (let f = 0; f < 3; f++) {
      const phi = random() * Math.PI * 2, fr = rr(0.25, 0.4);
      shrubFlowers.push({ pos: [t.x + Math.cos(phi) * r * 0.8, t.h + r * 0.6 + random() * r * 0.3, t.z + Math.sin(phi) * r * 0.8],
        scale: [fr, fr, fr], color: pick(SHRUB_FLOWERS) });
    }
  }
  makeInstanced(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.85 }), shrubBlobs);
  makeInstanced(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: 0.45 }), shrubFlowers);

  // Capim
  const grassItems = scatter(40000, 6000, (x, z, c, h, ny) =>
    notNearTrack(x, z) && ny > 0.6 && (c === 'grama' || (c === 'terra' && random() < 0.5))
  ).map(t => {
    const sx = rr(0.5, 0.9), sy = rr(0.6, 1.4);
    return { pos: [t.x, t.h, t.z], rot: t.rot, scale: [sx, sy, sx], color: pick(GRASS) };
  });
  makeInstanced(new THREE.ConeGeometry(0.22, 1, 4).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), grassItems);

  // Troncos caídos
  const logItems = scatter(20000, 50, (x, z, c) =>
    notNearTrack(x, z) && (c === 'grama' || c === 'terra') && random() < 0.01
  ).map(t => ({ pos: [t.x, t.h + 0.35, t.z], rot: t.rot, scale: [1, 1, 1], color: '#5a3e26' }));
  makeInstanced(new THREE.CylinderGeometry(0.35, 0.4, 5, 8).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }), logItems);

  // Poças de lama
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x2a1f16, roughness: 0.15, metalness: 0.2 });
  for (const m of MUD_ZONES) {
    for (let k = 0; k < 4; k++) {
      const ang = random() * Math.PI * 2, d = rr(0, m.r * 0.6);
      const x = m.x + Math.cos(ang) * d, z = m.z + Math.sin(ang) * d;
      const r = rr(4, 9);
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), puddleMat);
      puddle.scale.set(r, 1, r * rr(0.6, 1));
      puddle.rotation.y = random() * Math.PI;
      puddle.position.set(x, rawHeight(x, z) - 0.6, z);
      puddle.receiveShadow = true;
      scene.add(puddle);
    }
  }

  // ---------- Motocicleta ----------
  const bike = new THREE.Group();
  const bikeMats = [];
  function part(geo, color, x, y, z, rx = 0, ry = 0, rz = 0, rough = 0.6, metal = 0) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true;
    bike.add(m);
    bikeMats.push({ mat, base: new THREE.Color(color) });
    return m;
  }
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.085, 12, 28);
  part(wheelGeo, 0x151515, 0, 0.34, -0.85, 0, Math.PI / 2, 0, 0.85);
  part(wheelGeo, 0x151515, 0, 0.34,  0.85, 0, Math.PI / 2, 0, 0.85);
  part(new THREE.BoxGeometry(0.22, 0.3, 1.2), 0xc0392b, 0, 0.72, 0.1, 0, 0, 0, 0.4, 0.2);
  part(new THREE.BoxGeometry(0.4, 0.34, 0.5), 0x333333, 0, 0.45, 0, 0, 0, 0, 0.7, 0.3);
  part(new THREE.BoxGeometry(0.42, 0.22, 0.62), 0xff6b00, 0, 0.98, 0.22, 0, 0, 0, 0.35);
  part(new THREE.BoxGeometry(0.3, 0.09, 0.6), 0x1d1d1d, 0, 0.97, -0.4, 0, 0, 0, 0.8);
  part(new THREE.BoxGeometry(0.12, 0.12, 1.2), 0x3a3f46, 0, 0.34, -0.45, 0, 0, 0, 0.5, 0.6);
  part(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), 0xb8c0c8, -0.14, 0.7, 0.9, -0.22, 0, 0, 0.3, 0.9);
  part(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), 0xb8c0c8,  0.14, 0.7, 0.9, -0.22, 0, 0, 0.3, 0.9);
  part(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), 0x222222, 0, 1.12, 0.68, 0, 0, Math.PI / 2, 0.4, 0.8);
  part(new THREE.BoxGeometry(0.2, 0.03, 0.5), 0x111111, 0, 0.78, 0.85, 0, 0, 0, 0.8);
  part(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), 0xb8c0c8, 0.22, 0.35, -0.5, Math.PI / 2, 0, 0, 0.3, 0.9);
  part(new THREE.CapsuleGeometry(0.18, 0.45, 4, 10), 0x2d3e50, 0, 1.25, -0.25, -0.6, 0, 0, 0.7);
  part(new THREE.BoxGeometry(0.14, 0.5, 0.2), 0x222222, -0.16, 0.7, -0.2, 0, 0, 0.2, 0.8);
  part(new THREE.BoxGeometry(0.14, 0.5, 0.2), 0x222222,  0.16, 0.7, -0.2, 0, 0, -0.2, 0.8);
  part(new THREE.SphereGeometry(0.17, 12, 10), 0xffb000, 0, 1.5, -0.42, 0, 0, 0, 0.3, 0.1);
  scene.add(bike);

  const marker = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff }));
  marker.visible = false; scene.add(marker);

  // ---------- Estado da moto ----------
  const bikeState = { x: 0, z: 0, fx: 0, fz: 1 };
  const bikePhys = { v: 0, dist: 0, mud: 0 };
  const input = { gas: false, brake: false };
  let riding = false;

  // ---------- Interface ----------
  const infoEl = document.getElementById('info');
  const hudEl = document.getElementById('hud');
  const btnRun = document.getElementById('run');
  const btnCam = document.getElementById('cam');
  const camModes = [['orbit', 'Câmera: órbita'], ['chase', 'Câmera: 3ª pessoa'], ['first', 'Câmera: 1ª pessoa']];
  let camIdx = 0;
  const orbit = { theta: 0.6, phi: 1.0, radius: 450, target: new THREE.Vector3(-150, 0, -150) };
  let follow = false;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function updateHUD() {
    const [x, z] = trackPos(bikePhys.dist);
    const cls = classify(x, z, normalY(x, z));
    const s = SURF[cls];
    const sink = depAt(x, z);
    const kmh = Math.round(bikePhys.v * 3.6);
    let status = 'andando';
    if (sink >= 0.38 && bikePhys.v < 1) status = '<b style="color:#ff5c5c">ATOLADO</b>, use Desatolar';
    else if (bikePhys.v < 0.5) status = 'parado';
    hudEl.innerHTML = `Velocidade <b>${kmh} km/h</b> · Superfície <b>${s.nome}</b> · ` +
      `Lama no corpo <b>${Math.round(bikePhys.mud * 100)}%</b> · Afundamento <b>${Math.round(sink * 100)} cm</b> · ${status}`;
    infoEl.innerHTML = `Progresso <b>${Math.round((bikePhys.dist / TRACK_LEN) * 100)}%</b> do percurso · altitude ${Math.round(heightAt(x, z))} m`;
  }
  function inspect(hit, normal) {
    const cls = classify(hit.x, hit.z, normal.y);
    const s = SURF[cls];
    marker.position.set(hit.x, hit.y + 1, hit.z); marker.visible = true;
    infoEl.innerHTML = `<b>${s.nome}</b> · μ ≈ ${s.mu.toFixed(2)} · resistência ao rolamento ≈ ${s.rr.toFixed(3)} · ` +
      `inclinação ~${Math.round(Math.acos(Math.min(1, normal.y)) * 180 / Math.PI)}° · altitude ${Math.round(hit.y)} m`;
  }

  // ---------- Física simplificada da moto (longitudinal) ----------
  function stepBike(dt) {
    const [x, z] = trackPos(bikePhys.dist);
    const cls = classify(x, z, normalY(x, z));
    const sf = SURF[cls];
    const mw = mudInfo(x, z).w;
    const sink = depAt(x, z);
    const mud = bikePhys.mud;
    let v = bikePhys.v;

    const vTop = (sf.vmax / 3.6) * (1 - 0.15 * mud);
    let a = 0;
    if (input.gas) a += 4.2 * Math.max(0, 1 - v / vTop) * (1 - 0.3 * mud);

    let aTr = sf.mu * G * 0.9 * (1 - 0.25 * mud);
    if (sink >= 0.38 && v < 1) aTr *= 0.25;
    a = Math.min(a, aTr);

    a -= sf.rr * G;
    a -= 0.02 * v * v;
    a -= mw * (0.3 + 1.2 * sink) * v;

    if (input.brake) a -= 6 * sf.mu;

    v = Math.max(0, v + a * dt);
    bikePhys.v = v;
    bikePhys.dist = Math.min(TRACK_LEN, bikePhys.dist + v * dt);

    bikePhys.mud = Math.min(1, Math.max(0, mud + (mw * 0.35 - (1 - mw) * 0.04) * dt));

    if (mw > 0.2) {
      const [bx, bz] = trackPos(bikePhys.dist);
      deform(bx, bz, (input.gas ? 0.3 : 0.1) * mw, dt);
    }

    if (bikePhys.dist >= TRACK_LEN) {
      riding = false; btnRun.textContent = '▶ Iniciar';
      bikePhys.v = 0;
    }
  }
  function unstuck() {
    const [x, z] = trackPos(bikePhys.dist);
    deform(x, z, -3, 0.5);
    bikePhys.v = 0;
    bikePhys.mud *= 0.5;
  }

  function updateBikePose() {
    const [x, z] = trackPos(bikePhys.dist);
    const [x2, z2] = trackPos(Math.min(TRACK_LEN, bikePhys.dist + 1));
    const [x1, z1] = trackPos(Math.max(0, bikePhys.dist - 1));
    let tx = x2 - x1, tz = z2 - z1;
    const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    bikeState.x = x; bikeState.z = z; bikeState.fx = tx; bikeState.fz = tz;
    bike.position.set(x, groundAt(x, z) + 0.34, z);
    bike.rotation.y = Math.atan2(tx, tz);
    for (const b of bikeMats) b.mat.color.copy(b.base).lerp(MUD_C, bikePhys.mud * 0.7);
  }

  function clampAboveGround(p, margin) {
    const gh = groundAt(p.x, p.z) + margin;
    if (p.y < gh) p.y = gh;
  }
  function updateCamera() {
    const mode = camModes[camIdx][0];
    const bx = bikeState.x, bz = bikeState.z;
    const by = groundAt(bx, bz);
    if (mode === 'orbit') {
      if (follow) orbit.target.lerp(new THREE.Vector3(bx, by + 1.5, bz), 0.12);
      orbit.target.y = groundAt(orbit.target.x, orbit.target.z) + 1.5;
      const sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
      camera.position.set(
        orbit.target.x + orbit.radius * sp * Math.cos(orbit.theta),
        orbit.target.y + orbit.radius * cp,
        orbit.target.z + orbit.radius * sp * Math.sin(orbit.theta));
      clampAboveGround(camera.position, 3);
      camera.lookAt(orbit.target);
    } else if (mode === 'chase') {
      camera.position.set(bx - bikeState.fx * 7, by + 3.2, bz - bikeState.fz * 7);
      clampAboveGround(camera.position, 1.5);
      camera.lookAt(bx + bikeState.fx * 4, by + 1.2, bz + bikeState.fz * 4);
    } else {
      camera.position.set(bx + bikeState.fx * 0.25, by + 1.45, bz + bikeState.fz * 0.25);
      camera.lookAt(bx + bikeState.fx * 30, by + 1.2, bz + bikeState.fz * 30);
    }
  }

  // ---------- Loop principal ----------
  let last = performance.now(), frames = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000, 0.05); last = t;
    if (riding) stepBike(dt);
    updateBikePose();
    syncTerrain(dt);
    updateCamera();
    renderer.render(scene, camera);
    if (frames++ % 6 === 0) updateHUD();
  }
  requestAnimationFrame(frame);

  function toggleRun() {
    if (riding) { riding = false; btnRun.textContent = '▶ Iniciar'; return; }
    if (bikePhys.dist >= TRACK_LEN) { bikePhys.dist = 0; bikePhys.v = 0; bikePhys.mud = 0; }
    riding = true; follow = true; last = performance.now();
    btnRun.textContent = '⏸ Pausar';
  }
  function zoomBy(f) { orbit.radius = Math.min(2600, Math.max(25, orbit.radius * f)); }

  // ---------- Teclado ----------
  const GAS_KEYS = ['ArrowUp', 'w', 'W'], BRAKE_KEYS = ['ArrowDown', 's', 'S'];
  window.addEventListener('keydown', e => {
    if (GAS_KEYS.includes(e.key)) { input.gas = true; e.preventDefault(); }
    if (BRAKE_KEYS.includes(e.key)) { input.brake = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', e => {
    if (GAS_KEYS.includes(e.key)) input.gas = false;
    if (BRAKE_KEYS.includes(e.key)) input.brake = false;
  });
  window.addEventListener('blur', () => { input.gas = false; input.brake = false; });

  // ---------- Câmera e seleção ----------
  const ptrs = new Map();
  let startP = null, pinchDist = null, pinched = false;
  const raycaster = new THREE.Raycaster();
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

  cv.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cv.setPointerCapture(e.pointerId);
    if (ptrs.size === 1) { startP = { x: e.clientX, y: e.clientY, moved: 0, right: e.button === 2 }; pinched = false; }
    if (ptrs.size === 2) { pinched = true; pinchDist = null; }
    follow = false;
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) zoomBy(pinchDist / d);
      pinchDist = d;
      return;
    }
    if (camModes[camIdx][0] !== 'orbit' || !startP) return;
    startP.moved += Math.abs(dx) + Math.abs(dy);
    if (startP.right || e.shiftKey) {
      const k = orbit.radius * 0.0015;
      const fx = -Math.cos(orbit.theta), fz = -Math.sin(orbit.theta);
      const rx = Math.sin(orbit.theta), rz = -Math.cos(orbit.theta);
      orbit.target.x += (-dx * rx + dy * fx) * k;
      orbit.target.z += (-dx * rz + dy * fz) * k;
    } else {
      orbit.theta -= dx * 0.005;
      orbit.phi = Math.min(1.5, Math.max(0.08, orbit.phi - dy * 0.004));
    }
  });
  function endPointer(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0) {
      if (startP && startP.moved < 6 && !pinched && camModes[camIdx][0] === 'orbit') {
        const rect = cv.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1,
                                      -((e.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObject(terrain, false);
        if (hits.length) inspect(hits[0].point, hits[0].face.normal);
      }
      startP = null; pinchDist = null;
    }
    if (ptrs.size < 2) pinchDist = null;
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);

  // ---------- Botões ----------
  function holdButton(id, key) {
    const el = document.getElementById(id);
    const on = e => { input[key] = true; e.preventDefault(); };
    const off = () => { input[key] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  holdButton('gas', 'gas');
  holdButton('brake', 'brake');

  document.getElementById('zm').onclick = () => zoomBy(0.8);
  document.getElementById('zp').onclick = () => zoomBy(1.25);
  document.getElementById('cen').onclick = () => {
    follow = false; camIdx = 0; btnCam.textContent = camModes[0][1];
    orbit.theta = 0.6; orbit.phi = 1.0; orbit.radius = 450;
    orbit.target.set(-150, groundAt(-150, -150) + 1.5, -150);
  };
  btnCam.onclick = () => {
    camIdx = (camIdx + 1) % camModes.length;
    btnCam.textContent = camModes[camIdx][1];
  };
  btnRun.onclick = toggleRun;
  document.getElementById('unstuck').onclick = unstuck;

  // ---------- Legenda ----------
  document.getElementById('legend').innerHTML = Object.values(SURF).map(s =>
    `<span class="chip"><span class="sw" style="background:${s.cor}"></span>${s.nome}</span>`).join('');

  orbit.target.set(-150, groundAt(-150, -150) + 1.5, -150);
})();
