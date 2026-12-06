// VYRKAL · Trilha Off-road
// Renderização, moto, câmera, efeitos e interface.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const C = window.TrailCore;
  const fatal = msg => {
    const box = $('fatal');
    if (box) {
      box.querySelector('p').textContent = msg;
      box.classList.add('show');
    }
  };

  if (!window.THREE) return fatal('Three.js não carregou. Sem ele o jogo não abre.');
  if (!C) return fatal('O núcleo da trilha não carregou. Recarregue a página.');

  const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) ||
    ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const IS_MOBILE = IS_TOUCH || Math.min(innerWidth, innerHeight) < 820;

  const BEST_KEY = 'vyrkal.trilha.best.v1';
  const MUD_COLOR = new THREE.Color('#5b3a22');
  const UP = new THREE.Vector3(0, 1, 0);

  const clamp = C.clamp;
  const lerp = C.lerp;
  const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

  let world, state, renderer, scene, camera, sun, moto, ctrl, rider;
  let terrain, dust, minimap, minimapCtx;
  let ready = false;
  let gameStarted = false;
  let introOpen = true;
  let camMode = 0;
  let frameCount = 0;
  let last = performance.now();
  let toastTimer = 0;

  const view = {
    pitch: 0,
    roll: 0,
    fov: 58,
    shake: 0,
    camPos: new THREE.Vector3(),
    camLook: new THREE.Vector3(),
    initialized: false
  };

  const controls = {
    keyThrottle: false,
    keyBrake: false,
    keyLeft: false,
    keyRight: false,
    touchThrottle: false,
    touchBrake: false,
    touchSteer: 0
  };

  const bikeSkin = [];
  const dustState = {
    max: IS_MOBILE ? 130 : 210,
    cursor: 0,
    accum: 0,
    pos: null,
    vel: null,
    life: null,
    maxLife: null,
    size: null,
    color: null,
    geo: null,
    points: null
  };

  function readInput() {
    return {
      throttle: controls.keyThrottle || controls.touchThrottle,
      brake: controls.keyBrake || controls.touchBrake,
      steer: clamp(
        (controls.keyRight ? 1 : 0) - (controls.keyLeft ? 1 : 0) + controls.touchSteer,
        -1, 1
      )
    };
  }

  // ------------------------------------------------------------------
  // Texturas procedurais
  // ------------------------------------------------------------------
  function grayscaleTexture(size, min, max, seed) {
    const rand = C.makeRandom(seed || 7);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      let v = min + rand() * (max - min);
      if (rand() < 0.035) v *= 0.74;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function skyTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#3d6f9f');
    grad.addColorStop(0.45, '#7fa8c4');
    grad.addColorStop(0.72, '#c8d8dc');
    grad.addColorStop(1, '#e7e4d7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 512);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function bannerTexture(text, sub, accent) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 160;
    const g = canvas.getContext('2d');
    g.fillStyle = '#14181d';
    g.fillRect(0, 0, 1024, 160);
    g.fillStyle = accent || '#ff6b00';
    g.fillRect(0, 0, 1024, 12);
    g.fillRect(0, 148, 1024, 12);

    // Faixa quadriculada nas pontas.
    for (let x = 0; x < 1024; x += 32) {
      g.fillStyle = (x / 32) % 2 ? '#e9e5d8' : '#1b1e22';
      g.fillRect(x, 18, 16, 10);
      g.fillRect(x + 16, 28, 16, 10);
      g.fillStyle = (x / 32) % 2 ? '#1b1e22' : '#e9e5d8';
      g.fillRect(x + 16, 18, 16, 10);
      g.fillRect(x, 28, 16, 10);
    }
    g.textAlign = 'center';
    g.fillStyle = '#f4f1e8';
    g.font = 'bold 68px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText(text, 512, 104);
    if (sub) {
      g.fillStyle = accent || '#ff6b00';
      g.font = 'bold 24px system-ui, sans-serif';
      g.fillText(sub, 512, 134);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // ------------------------------------------------------------------
  // Cena
  // ------------------------------------------------------------------
  function buildScene() {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.4 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.insertBefore(renderer.domElement, document.body.firstChild);

    scene = new THREE.Scene();
    const fogColor = 0xc7d5d8;
    scene.fog = new THREE.Fog(fogColor, 220, 1400);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(3200, 32, 18),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
    );
    sky.renderOrder = -10;
    scene.add(sky);

    camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.4, 5000);
    scene.add(new THREE.HemisphereLight(0xdcecf5, 0x3f3427, 1.05));
    scene.add(new THREE.AmbientLight(0xffffff, 0.12));

    sun = new THREE.DirectionalLight(0xfff0d8, 2.35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(IS_MOBILE ? 1024 : 2048, IS_MOBILE ? 1024 : 2048);
    sun.shadow.camera.left = -85;
    sun.shadow.camera.right = 85;
    sun.shadow.camera.top = 85;
    sun.shadow.camera.bottom = -85;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.55;
    scene.add(sun);
    scene.add(sun.target);

    window.addEventListener('resize', onResize);
  }

  function onResize() {
    if (!renderer) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.4 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------
  // Terreno
  // ------------------------------------------------------------------
  function buildTerrain() {
    const SEG = IS_MOBILE ? 150 : 190;
    const size = world.half * 2;
    const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, world.heightAt(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();

    const normal = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const tmp = new THREE.Color();
    const keys = Object.keys(world.surfaces);
    const palette = {};
    for (const k of keys) palette[k] = new THREE.Color(world.surfaces[k].cor);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const key = world.classify(x, z, normal.getY(i));
      tmp.copy(palette[key] || palette.terra);
      const n = world.perlin(x * 0.035 + 4, z * 0.035 - 9);
      const shade = 0.88 + n * 0.10 + world.perlin(x * 0.006, z * 0.006) * 0.06;
      tmp.multiplyScalar(shade);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const detail = grayscaleTexture(128, 205, 255, 31);
    detail.repeat.set(size / 9, size / 9);
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail,
      roughness: 0.97,
      metalness: 0
    });
    terrain = new THREE.Mesh(geo, material);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    scene.add(terrain);
  }

  function buildTrailRibbon() {
    const count = Math.ceil(world.trackLength / 2);
    const cols = 7;
    const rows = count + 1;
    const positions = new Float32Array(rows * cols * 3);
    const colors = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices = [];
    const cross = [-1, -0.68, -0.34, 0, 0.34, 0.68, 1];
    const color = new THREE.Color();
    const mud = new THREE.Color('#4a3423');
    const SURF = world.surfaces;

    for (let i = 0; i < rows; i++) {
      const s = (i / count) * world.trackLength;
      const p = world.trackPointAt(s);
      const half = world.trackHalfWidth * (0.92 + 0.12 * world.perlin(s * 0.05, 4.2));
      const rightX = -p.tz, rightZ = p.tx;
      const section = world.sectionAt(s / world.trackLength);
      const base = new THREE.Color(SURF[section].cor);

      for (let j = 0; j < cols; j++) {
        const t = cross[j];
        const px = p.x + rightX * t * half;
        const pz = p.z + rightZ * t * half;
        const py = world.heightAt(px, pz) + 0.045;
        const idx = i * cols + j;
        positions[idx * 3] = px;
        positions[idx * 3 + 1] = py;
        positions[idx * 3 + 2] = pz;

        const m = world.mudAt(px, pz);
        color.copy(base);
        if (m > 0) color.lerp(mud, m * 0.72);
        const grain = 0.92 + world.perlin(px * 0.10 + 7, pz * 0.10 - 3) * 0.09;
        const rut = Math.exp(-Math.pow((Math.abs(t) - 0.36) / 0.17, 2));
        const edge = j === 0 || j === cols - 1 ? 0.78 : 1;
        color.multiplyScalar(grain * edge * (1 - rut * 0.20));
        colors[idx * 3] = color.r;
        colors[idx * 3 + 1] = color.g;
        colors[idx * 3 + 2] = color.b;

        uvs[idx * 2] = t * 0.5 + 0.5;
        uvs[idx * 2 + 1] = s / 5.5;
      }
    }

    for (let i = 0; i < count; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = (i + 1) * cols + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const detail = grayscaleTexture(128, 178, 255, 77);
    detail.repeat.set(1, 1);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail,
      roughness: 0.99,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const ribbon = new THREE.Mesh(geo, mat);
    ribbon.receiveShadow = true;
    scene.add(ribbon);
  }

  // ------------------------------------------------------------------
  // Vegetação e pedras (instanciadas)
  // ------------------------------------------------------------------
  function makeInstanced(geo, material, items, castShadow) {
    const mesh = new THREE.InstancedMesh(geo, material, items.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (it.color != null) {
        color.set(it.color);
        mesh.setColorAt(i, color);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = !!castShadow;
    mesh.receiveShadow = false;
    scene.add(mesh);
    return mesh;
  }

  function buildScenery() {
    const rand = C.makeRandom(9137);
    const pineTrunks = [], pinesLow = [], pinesHigh = [], broadTrunks = [], broadCrowns = [], rocks = [], bushes = [];
    const pineColors = ['#2e5c2c', '#376b30', '#2a5128', '#417437'];
    const broadColors = ['#417a34', '#4f8a39', '#356b2d', '#5b8f3d', '#7a8a35'];
    const rockColors = ['#6c6f70', '#7b7970', '#5f6467', '#8a8275'];
    const bushColors = ['#3f6d31', '#4b7c37', '#355f2b'];

    const total = IS_MOBILE ? 150 : 260;
    let attempts = 0;
    while (pineTrunks.length + broadTrunks.length < total && attempts < total * 12) {
      attempts++;
      const x = (rand() * 2 - 1) * (world.half - 55);
      const z = (rand() * 2 - 1) * (world.half - 55);
      const nt = world.nearestTrack(x, z);
      if (nt.dist < 12.5) continue;
      if (world.mudAt(x, z) > 0.05) continue;
      const normal = world.normalAt(x, z);
      if (normal.y < 0.72) continue;
      const ground = world.heightAt(x, z);
      const scale = 0.75 + rand() * 0.95;
      const ry = rand() * Math.PI * 2;

      if (rand() < 0.6) {
        const trunkH = 2.4 * scale;
        pineTrunks.push({ x, y: ground + trunkH * 0.5, z, sx: scale, sy: trunkH, sz: scale, ry, color: '#4b3929' });
        pinesLow.push({
          x, y: ground + trunkH * 0.9, z, sx: 1.45 * scale, sy: 1.9 * scale, sz: 1.45 * scale,
          ry, color: pineColors[Math.floor(rand() * pineColors.length)]
        });
        pinesHigh.push({
          x, y: ground + trunkH * 1.55, z, sx: 1.0 * scale, sy: 1.65 * scale, sz: 1.0 * scale,
          ry: ry + 0.4, color: pineColors[Math.floor(rand() * pineColors.length)]
        });
      } else {
        const trunkH = 1.9 * scale;
        broadTrunks.push({ x, y: ground + trunkH * 0.5, z, sx: scale * 0.9, sy: trunkH, sz: scale * 0.9, ry, color: '#5a4430' });
        broadCrowns.push({
          x, y: ground + trunkH + 0.65 * scale, z,
          sx: 1.65 * scale, sy: 1.25 * scale, sz: 1.55 * scale,
          ry, color: broadColors[Math.floor(rand() * broadColors.length)]
        });
      }
    }

    for (let i = 0; i < (IS_MOBILE ? 70 : 120); i++) {
      const x = (rand() * 2 - 1) * (world.half - 40);
      const z = (rand() * 2 - 1) * (world.half - 40);
      const nt = world.nearestTrack(x, z);
      if (nt.dist < 6.5) continue;
      const s = 0.45 + rand() * 1.7;
      rocks.push({
        x, y: world.heightAt(x, z) + s * 0.24, z,
        sx: s * (0.8 + rand() * 0.6), sy: s * (0.55 + rand() * 0.4), sz: s * (0.8 + rand() * 0.6),
        rx: rand() * 0.7, ry: rand() * Math.PI * 2, rz: rand() * 0.5,
        color: rockColors[Math.floor(rand() * rockColors.length)]
      });
    }

    for (let i = 0; i < (IS_MOBILE ? 80 : 160); i++) {
      const x = (rand() * 2 - 1) * (world.half - 30);
      const z = (rand() * 2 - 1) * (world.half - 30);
      const nt = world.nearestTrack(x, z);
      if (nt.dist < 5 || nt.dist > 60) continue;
      const s = 0.35 + rand() * 0.7;
      bushes.push({
        x, y: world.heightAt(x, z) + s * 0.18, z,
        sx: s * 1.3, sy: s * 0.55, sz: s * 1.1,
        ry: rand() * Math.PI * 2,
        color: bushColors[Math.floor(rand() * bushColors.length)]
      });
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true });

    if (pineTrunks.length) {
      makeInstanced(new THREE.CylinderGeometry(0.13, 0.22, 1, 6), trunkMat, pineTrunks, true);
      makeInstanced(new THREE.ConeGeometry(1, 2.2, 7), leafMat, pinesLow, true);
      makeInstanced(new THREE.ConeGeometry(1, 2.0, 7), leafMat, pinesHigh, true);
    }
    if (broadTrunks.length) {
      makeInstanced(new THREE.CylinderGeometry(0.16, 0.26, 1, 6), trunkMat, broadTrunks, true);
      makeInstanced(new THREE.IcosahedronGeometry(1, 0), leafMat, broadCrowns, true);
    }
    if (rocks.length) makeInstanced(new THREE.DodecahedronGeometry(1, 0), rockMat, rocks, true);
    if (bushes.length) makeInstanced(new THREE.IcosahedronGeometry(1, 0), leafMat, bushes, false);

    // Balizas da trilha.
    const posts = [], caps = [];
    for (let s = 0; s < world.trackLength; s += 29) {
      const p = world.trackPointAt(s);
      const rx = -p.tz, rz = p.tx;
      for (const side of [-1, 1]) {
        const x = p.x + rx * side * (world.trackHalfWidth + 2.2);
        const z = p.z + rz * side * (world.trackHalfWidth + 2.2);
        const y = world.heightAt(x, z);
        posts.push({ x, y: y + 0.42, z, sx: 1, sy: 0.84, sz: 1, ry: 0.08 * side, color: '#d9d2bd' });
        caps.push({ x, y: y + 0.86, z, sx: 1, sy: 1, sz: 1, color: '#ff6b00' });
      }
    }
    makeInstanced(new THREE.CylinderGeometry(0.045, 0.055, 1, 5), trunkMat, posts, false);
    makeInstanced(new THREE.BoxGeometry(0.13, 0.11, 0.13), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), caps, false);
  }

  // ------------------------------------------------------------------
  // Poças, portais e placas
  // ------------------------------------------------------------------
  function buildGate(p, title, sub, accent, big) {
    const group = new THREE.Group();
    group.position.set(p.x, world.heightAt(p.x, p.z), p.z);
    group.rotation.y = Math.atan2(p.tx, p.tz);

    const wood = new THREE.MeshStandardMaterial({ color: big ? 0x252a2f : 0x3b3f43, roughness: 0.82 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff6b00, roughness: 0.55 });
    const postH = big ? 4.4 : 3.5;
    const span = big ? 4.35 : 4.0;

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, postH, 0.22), wood);
      post.position.set(side * span, postH / 2, 0);
      post.castShadow = true;
      group.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.55), orange);
      foot.position.set(side * span, 0.11, 0);
      group.add(foot);
    }

    const top = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.3, 0.16, 0.24), orange);
    top.position.set(0, postH - 0.18, 0);
    top.castShadow = true;
    group.add(top);

    const tex = bannerTexture(title, sub, accent);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 2 - 0.15, big ? 1.15 : 0.95),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })
    );
    banner.position.set(0, postH - 0.78, 0.02);
    banner.rotation.y = Math.PI;
    group.add(banner);

    scene.add(group);
    return group;
  }

  function buildGatesAndMud() {
    buildGate(world.startLine, 'VYRKAL', 'LARGADA / CHEGADA', '#ff6b00', true);
    for (const cp of world.checkpoints) {
      buildGate(cp, String(cp.index), 'CHECKPOINT', '#ff6b00', false);
    }

    const mudMat = new THREE.MeshStandardMaterial({
      color: 0x2c241b,
      roughness: 0.16,
      metalness: 0.28
    });
    const rand = C.makeRandom(552);
    for (const zone of world.mudZones) {
      for (let i = 0; i < 5; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = rand() * zone.r * 0.66;
        const x = zone.x + Math.cos(ang) * dist;
        const z = zone.z + Math.sin(ang) * dist;
        const r = 2.4 + rand() * 4.6;
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 26), mudMat);
        disc.rotation.x = -Math.PI / 2;
        disc.rotation.z = rand() * Math.PI;
        disc.scale.set(r, r * (0.55 + rand() * 0.4), 1);
        disc.position.set(x, world.heightAt(x, z) + 0.055, z);
        disc.receiveShadow = true;
        scene.add(disc);
      }

      // Junco / capim alto nas bordas da lama.
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x3c5a2e, roughness: 0.95, side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = zone.r * (0.75 + rand() * 0.22);
        const x = zone.x + Math.cos(ang) * dist;
        const z = zone.z + Math.sin(ang) * dist;
        const h = 0.5 + rand() * 0.6;
        const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.16, h), grassMat);
        blade.position.set(x, world.heightAt(x, z) + h / 2, z);
        blade.rotation.y = rand() * Math.PI;
        scene.add(blade);
      }
    }
  }

  // ------------------------------------------------------------------
  // Moto e piloto
  // ------------------------------------------------------------------
  function buildBike() {
    moto = new CRF250F();
    scene.add(moto);
    ctrl = new CRF250FController(moto);
    rider = new Rider(moto);

    const seen = new Set();
    moto.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seen.has(m) || !m.color) continue;
        seen.add(m);
        bikeSkin.push({ mat: m, base: m.color.clone() });
      }
    });
  }

  function applyBikeMud(amount) {
    const t = clamp(amount, 0, 1) * 0.62;
    for (const entry of bikeSkin) {
      const metal = entry.mat.metalness || 0;
      entry.mat.color.copy(entry.base).lerp(MUD_COLOR, t * (1 - metal * 0.72));
    }
    if (rider) rider.setMud(amount);
  }

  function updateBikeVisual(dt) {
    const s = state;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const rx = -Math.cos(s.yaw), rz = Math.sin(s.yaw);

    const hF = world.heightAt(s.x + fx * 1.15, s.z + fz * 1.15);
    const hB = world.heightAt(s.x - fx * 1.15, s.z - fz * 1.15);
    const hR = world.heightAt(s.x + rx * 0.72, s.z + rz * 0.72);
    const hL = world.heightAt(s.x - rx * 0.72, s.z - rz * 0.72);

    let pitchTarget = -Math.atan2(hF - hB, 2.3);
    let rollTarget = -Math.atan2(hR - hL, 1.44);

    if (s.airborne) {
      pitchTarget = -Math.atan2(s.vy, Math.max(7, Math.abs(s.speed))) * 0.62;
      rollTarget *= 0.35;
    } else {
      const wheelie = clamp(s.longAccel, 0, 10) * 0.006 * clamp(1 - Math.abs(s.speed) / 22, 0, 1);
      const dive = clamp(-s.longAccel, 0, 12) * 0.0035;
      pitchTarget -= wheelie;
      pitchTarget += dive;
    }

    rollTarget += s.steer * 0.44 * clamp(Math.abs(s.speed) / 11, 0, 1) * (s.airborne ? 0.35 : 1);
    view.pitch = damp(view.pitch, pitchTarget, s.airborne ? 4 : 9, dt);
    view.roll = damp(view.roll, rollTarget, 7, dt);

    moto.position.set(s.x, s.y + 0.015, s.z);
    moto.rotation.order = 'YXZ';
    moto.rotation.x = view.pitch;
    moto.rotation.y = s.yaw;
    moto.rotation.z = view.roll;

    ctrl.setDirecao(-s.steer * 0.42);
    ctrl.setCompressao(s.susp);
    ctrl.setBalanca(0.05 + s.susp * 0.28 + (s.airborne ? 0.16 : 0));
    ctrl.setRolagem(s.wheelSpin);

    applyBikeMud(s.mud);
    rider.update(s, dt);
    rider.visible = camMode !== 1;
  }

  // ------------------------------------------------------------------
  // Poeira e lama
  // ------------------------------------------------------------------
  function buildDust() {
    const n = dustState.max;
    dustState.pos = new Float32Array(n * 3);
    dustState.vel = new Float32Array(n * 3);
    dustState.life = new Float32Array(n);
    dustState.maxLife = new Float32Array(n);
    dustState.size = new Float32Array(n);
    dustState.color = new Float32Array(n * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dustState.pos, 3));
    geo.setAttribute('aLife', new THREE.BufferAttribute(dustState.life, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(dustState.size, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(dustState.color, 3));
    dustState.geo = geo;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {},
      vertexShader: `
        attribute float aLife;
        attribute float aSize;
        attribute vec3 aColor;
        varying float vLife;
        varying vec3 vColor;
        void main() {
          vLife = aLife;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float grow = 1.55 - 0.55 * aLife;
          gl_PointSize = aSize * grow * (320.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vLife;
        varying vec3 vColor;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float r = length(d);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.06, r) * vLife * 0.52;
          gl_FragColor = vec4(vColor, a);
        }
      `
    });
    dust = new THREE.Points(geo, mat);
    dust.frustumCulled = false;
    dust.renderOrder = 5;
    scene.add(dust);
  }

  function dustColorForSurface() {
    const id = state.surface;
    if (id === 'lama') return [0.31, 0.20, 0.12];
    if (id === 'cascalho' || id === 'pedras') return [0.56, 0.53, 0.48];
    if (id === 'areia') return [0.72, 0.60, 0.39];
    if (id === 'grama') return [0.36, 0.40, 0.25];
    return [0.58, 0.45, 0.29];
  }

  function spawnDust(n, impact) {
    if (!dust) return;
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    const rx = -Math.cos(state.yaw), rz = Math.sin(state.yaw);
    const base = dustColorForSurface();
    const speed = Math.abs(state.speed);
    for (let k = 0; k < n; k++) {
      const i = dustState.cursor;
      dustState.cursor = (i + 1) % dustState.max;
      const lateral = (Math.random() - 0.5) * 0.35;
      dustState.pos[i * 3] = state.x - fx * 0.66 + rx * lateral;
      dustState.pos[i * 3 + 1] = state.y + 0.13 + Math.random() * 0.12;
      dustState.pos[i * 3 + 2] = state.z - fz * 0.66 + rz * lateral;
      const back = 0.8 + speed * 0.10 + Math.random() * 0.8;
      dustState.vel[i * 3] = -fx * back + rx * (Math.random() - 0.5) * 0.9;
      dustState.vel[i * 3 + 1] = (impact ? 0.5 : 0.45) + Math.random() * (impact ? 1.8 : 0.8);
      dustState.vel[i * 3 + 2] = -fz * back + rz * (Math.random() - 0.5) * 0.9;
      const life = (impact ? 1.5 : 0.75) + Math.random() * 0.6;
      dustState.life[i] = 1;
      dustState.maxLife[i] = life;
      dustState.size[i] = (impact ? 0.55 : 0.26) + Math.random() * (impact ? 0.55 : 0.34);
      const c = impact ? [0.62, 0.50, 0.34] : base;
      dustState.color[i * 3] = c[0] * (0.9 + Math.random() * 0.2);
      dustState.color[i * 3 + 1] = c[1] * (0.9 + Math.random() * 0.2);
      dustState.color[i * 3 + 2] = c[2] * (0.9 + Math.random() * 0.2);
    }
  }

  function updateDust(dt) {
    if (!dust) return;
    if (gameStarted && !introOpen && !state.airborne && Math.abs(state.speed) > 2.2) {
      const surf = world.surfaces[state.surface] || world.surfaces.terra;
      const rate = (1.5 + Math.abs(state.speed) * 0.5) * (state.surface === 'lama' ? 1.6 : 1) *
        (controls.keyThrottle || controls.touchThrottle ? 1.25 : 0.75);
      dustState.accum += dt * rate;
      while (dustState.accum >= 1) {
        dustState.accum -= 1;
        spawnDust(1, false);
      }
    } else {
      dustState.accum = 0;
    }

    for (let i = 0; i < dustState.max; i++) {
      if (dustState.life[i] <= 0) {
        dustState.pos[i * 3 + 1] = -999;
        continue;
      }
      dustState.life[i] -= dt / dustState.maxLife[i];
      if (dustState.life[i] <= 0) {
        dustState.life[i] = 0;
        dustState.pos[i * 3 + 1] = -999;
        continue;
      }
      dustState.vel[i * 3 + 1] -= 1.35 * dt;
      dustState.vel[i * 3] *= 0.985;
      dustState.vel[i * 3 + 2] *= 0.985;
      dustState.pos[i * 3] += dustState.vel[i * 3] * dt;
      dustState.pos[i * 3 + 1] += dustState.vel[i * 3 + 1] * dt;
      dustState.pos[i * 3 + 2] += dustState.vel[i * 3 + 2] * dt;
    }

    dustState.geo.attributes.position.needsUpdate = true;
    dustState.geo.attributes.aLife.needsUpdate = true;
    dustState.geo.attributes.aSize.needsUpdate = true;
    dustState.geo.attributes.aColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------
  // Câmera
  // ------------------------------------------------------------------
  function updateCamera(dt) {
    const s = state;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);

    if (!gameStarted || introOpen) {
      const t = performance.now() * 0.00021 + 0.6;
      const dist = 7.2;
      view.camPos.set(s.x + Math.sin(t) * dist, s.y + 2.9, s.z + Math.cos(t) * dist);
      view.camLook.set(s.x, s.y + 1.15, s.z);
    } else if (camMode === 1) {
      view.camPos.set(
        s.x + fx * 0.18,
        s.y + 1.57 - s.susp * 0.25,
        s.z + fz * 0.18
      );
      view.camLook.set(s.x + fx * 28, s.y + 1.22 - s.susp * 0.15, s.z + fz * 28);
    } else {
      const speed = Math.abs(s.speed);
      const dist = 6.3 + speed * 0.065;
      const height = 2.55 + speed * 0.016;
      const side = s.steer * 0.35 * clamp(speed / 14, 0, 1);
      view.camPos.set(
        s.x - fx * dist + Math.cos(s.yaw) * side,
        s.y + height + (s.airborne ? 0.35 : 0),
        s.z - fz * dist - Math.sin(s.yaw) * side
      );
      view.camLook.set(
        s.x + fx * (4.2 + speed * 0.08),
        s.y + 1.15 + (s.airborne ? 0.25 : 0),
        s.z + fz * (4.2 + speed * 0.08)
      );
    }

    const smooth = view.initialized && gameStarted ? 1 - Math.exp(-dt * 7.5) : 1;
    camera.position.lerp(view.camPos, smooth);
    const lookSmooth = view.initialized && gameStarted ? 1 - Math.exp(-dt * 9) : 1;
    // Guarda o alvo suavizado em um vetor próprio.
    if (!view.lookInit) {
      view.lookInit = true;
      view.camLookSmoothed = view.camLook.clone();
    }
    view.camLookSmoothed.lerp(view.camLook, lookSmooth);

    // Evita câmera dentro do chão.
    const minY = world.heightAt(camera.position.x, camera.position.z) + 1.05;
    if (camera.position.y < minY) camera.position.y = minY;

    view.shake *= Math.exp(-dt * 5.5);
    const shake = view.shake;
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake * 0.7;
    camera.position.z += (Math.random() - 0.5) * shake;

    camera.lookAt(
      view.camLookSmoothed.x + (Math.random() - 0.5) * shake * 0.35,
      view.camLookSmoothed.y + (Math.random() - 0.5) * shake * 0.25,
      view.camLookSmoothed.z + (Math.random() - 0.5) * shake * 0.35
    );

    const speed = Math.abs(state.speed);
    const targetFov = 57 + Math.min(13, speed * 0.42) + (state.airborne ? 2.5 : 0);
    view.fov = damp(view.fov, targetFov, 3.2, dt);
    if (Math.abs(camera.fov - view.fov) > 0.02) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }

    view.initialized = true;
  }

  // ------------------------------------------------------------------
  // Sol / sombras acompanham a moto
  // ------------------------------------------------------------------
  function updateSun() {
    sun.position.set(state.x + 82, state.y + 135, state.z + 48);
    sun.target.position.set(state.x, state.y, state.z);
    sun.target.updateMatrixWorld();
  }

  // ------------------------------------------------------------------
  // Interface
  // ------------------------------------------------------------------
  function fmtTime(sec) {
    if (!Number.isFinite(sec)) return '--:--.-';
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function showToast(title, sub, ms) {
    const el = $('toast');
    const t = $('toast-title');
    const s = $('toast-sub');
    if (!el) return;
    t.textContent = title;
    s.textContent = sub || '';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2300);
  }

  function updateHUD() {
    if (!state) return;
    const speed = Math.abs(state.speed) * 3.6;
    const kmh = Math.round(speed);
    const surf = world.surfaces[state.surface] || world.surfaces.terra;

    $('speed').textContent = kmh;
    $('gear').textContent = state.speed < -0.3 ? 'R' : state.speed < 0.5 ? 'N' : String(Math.min(5, 1 + Math.floor(speed / 21)));
    $('surface').textContent = surf.nome;
    $('surface-dot').style.background = surf.cor;
    $('timer').textContent = fmtTime(state.lapTime);
    $('best').textContent = state.bestLap > 0 ? fmtTime(state.bestLap) : '--:--.-';
    $('lap').textContent = 'VOLTA ' + (state.lap + 1);
    $('speed-fill').style.width = clamp(speed / 120, 0, 1) * 100 + '%';

    const cps = world.checkpoints;
    if (state.nextCp < cps.length) {
      const cp = cps[state.nextCp];
      const d = Math.hypot(state.x - cp.x, state.z - cp.z);
      $('cp').textContent = 'CP ' + (state.nextCp + 1) + '/' + cps.length + ' · ' + Math.round(d) + ' m';
    } else {
      const d = Math.hypot(state.x - world.startLine.x, state.z - world.startLine.z);
      $('cp').textContent = 'RETA FINAL · ' + Math.round(d) + ' m';
    }

    const status = $('status');
    let statusText = '';
    if (state.airborne) statusText = 'NO AR';
    else if (state.mud > 0.62 && Math.abs(state.speed) < 1.4) statusText = 'ATOLADO · DÊ RÉ';
    else if (state.offTrack) statusText = 'FORA DA TRILHA';
    else if (state.surface === 'lama') statusText = 'LAMA';
    if (statusText) {
      status.textContent = statusText;
      status.classList.add('show');
    } else {
      status.classList.remove('show');
    }

    drawMinimap();
  }

  function setupMinimap() {
    minimap = $('minimap');
    if (!minimap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    minimap.width = 168 * dpr;
    minimap.height = 168 * dpr;
    minimapCtx = minimap.getContext('2d');
    minimapCtx.scale(dpr, dpr);

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of world.trackSamples) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const pad = 16;
    const span = Math.max(maxX - minX, maxZ - minZ);
    minimap._map = {
      minX, minZ,
      scale: (168 - pad * 2) / span,
      offsetX: (168 - (maxX - minX) * ((168 - pad * 2) / span)) / 2,
      offsetZ: (168 - (maxZ - minZ) * ((168 - pad * 2) / span)) / 2
    };
  }

  function mapPoint(x, z) {
    const m = minimap._map;
    return [
      m.offsetX + (x - m.minX) * m.scale,
      m.offsetZ + (z - m.minZ) * m.scale
    ];
  }

  function drawMinimap() {
    if (!minimapCtx || !minimap._map) return;
    const g = minimapCtx;
    g.clearRect(0, 0, 168, 168);

    g.fillStyle = 'rgba(14,18,22,0.78)';
    g.beginPath();
    g.roundRect ? g.roundRect(0, 0, 168, 168, 18) : g.rect(0, 0, 168, 168);
    g.fill();

    // Trilha.
    g.beginPath();
    const pts = world.trackSamples;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = mapPoint(pts[i].x, pts[i].z);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.65)';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = '#d8b47b';
    g.lineWidth = 3;
    g.stroke();

    // Lama.
    for (const m of world.mudZones) {
      const [x, y] = mapPoint(m.x, m.z);
      g.beginPath();
      g.arc(x, y, Math.max(2.5, m.r * minimap._map.scale * 0.8), 0, Math.PI * 2);
      g.fillStyle = 'rgba(78,52,33,0.85)';
      g.fill();
    }

    // Largada.
    {
      const [x, y] = mapPoint(world.startLine.x, world.startLine.z);
      g.fillStyle = '#f3efe2';
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }

    // Checkpoints.
    world.checkpoints.forEach((cp, i) => {
      const [x, y] = mapPoint(cp.x, cp.z);
      const done = i < state.nextCp;
      const next = i === state.nextCp;
      g.beginPath();
      g.arc(x, y, next ? 4.4 : 2.6, 0, Math.PI * 2);
      g.fillStyle = done ? '#7fd18e' : next ? '#ff8a2a' : 'rgba(240,235,220,0.5)';
      g.fill();
      if (next) {
        g.strokeStyle = 'rgba(255,138,42,0.55)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, 7.5, 0, Math.PI * 2);
        g.stroke();
      }
    });

    // Jogador.
    const [px, py] = mapPoint(state.x, state.z);
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    const rx = -fz, rz = fx;
    g.beginPath();
    g.moveTo(px + fx * 8, py + fz * 8);
    g.lineTo(px - fx * 4 + rx * 4.6, py - fz * 4 + rz * 4.6);
    g.lineTo(px - fx * 4 - rx * 4.6, py - fz * 4 - rz * 4.6);
    g.closePath();
    g.fillStyle = '#ff6b00';
    g.fill();
    g.strokeStyle = '#fff4e2';
    g.lineWidth = 1.2;
    g.stroke();
  }

  function updateIntroBest() {
    const el = $('intro-best');
    if (el) el.textContent = state && state.bestLap > 0 ? fmtTime(state.bestLap) : '--:--.-';
  }

  // ------------------------------------------------------------------
  // Início / pausa / reset
  // ------------------------------------------------------------------
  function startGame() {
    if (!ready) return;
    introOpen = false;
    gameStarted = true;
    $('intro').classList.remove('show');
    $('hud').classList.add('show');
    last = performance.now();
    if (state && !state.running) {
      // O cronômetro só começa no primeiro comando, mas a dica some agora.
    }
    if (IS_TOUCH) document.body.classList.add('touch');
  }

  function openIntro() {
    if (!ready) return;
    introOpen = true;
    $('intro').classList.add('show');
    if (gameStarted) $('start-btn').textContent = '▶ CONTINUAR';
    updateIntroBest();
  }

  function restartLap() {
    if (!ready) return;
    const best = state.bestLap;
    state = C.createBikeState(world);
    state.bestLap = best;
    view.initialized = false;
    view.lookInit = false;
    last = performance.now();
    introOpen = false;
    gameStarted = true;
    $('intro').classList.remove('show');
    $('hud').classList.add('show');
    showToast('VOLTA REINICIADA', 'Largada novamente');
  }

  function resetToTrail() {
    C.resetBike(world, state, false);
    view.initialized = false;
    view.lookInit = false;
    showToast('DE VOLTA À TRILHA', 'A moto foi reposicionada');
  }

  function toggleCamera() {
    camMode = camMode === 0 ? 1 : 0;
    $('btn-cam').textContent = camMode === 0 ? '3ª PESSOA' : '1ª PESSOA';
    if (rider) rider.visible = camMode !== 1;
  }

  // ------------------------------------------------------------------
  // Entrada
  // ------------------------------------------------------------------
  function bindInput() {
    const codeMap = {
      KeyW: 'keyThrottle', ArrowUp: 'keyThrottle',
      KeyS: 'keyBrake', ArrowDown: 'keyBrake',
      KeyA: 'keyLeft', ArrowLeft: 'keyLeft',
      KeyD: 'keyRight', ArrowRight: 'keyRight'
    };
    window.addEventListener('keydown', e => {
      if (e.code === 'Enter' && introOpen) { e.preventDefault(); startGame(); return; }
      if (e.code === 'KeyR' && gameStarted) { e.preventDefault(); resetToTrail(); return; }
      if (e.code === 'KeyC' && gameStarted) { e.preventDefault(); toggleCamera(); return; }
      if (e.code === 'KeyH' && gameStarted) { e.preventDefault(); openIntro(); return; }
      if (e.code === 'Escape' && gameStarted) { e.preventDefault(); openIntro(); return; }
      const key = codeMap[e.code];
      if (key) {
        controls[key] = true;
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => {
      const key = codeMap[e.code];
      if (key) {
        controls[key] = false;
        e.preventDefault();
      }
    });
    window.addEventListener('blur', () => {
      controls.keyThrottle = false;
      controls.keyBrake = false;
      controls.keyLeft = false;
      controls.keyRight = false;
      controls.touchThrottle = false;
      controls.touchBrake = false;
      controls.touchSteer = 0;
    });

    // Joystick de direção.
    const stick = $('stick');
    const knob = $('stick-knob');
    let stickPointer = null;
    let center = { x: 0, y: 0 };

    function stickMove(e) {
      if (stickPointer !== e.pointerId) return;
      const max = 46;
      let dx = e.clientX - center.x;
      let dy = e.clientY - center.y;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      controls.touchSteer = clamp(dx / max, -1, 1);
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      e.preventDefault();
    }
    function stickEnd(e) {
      if (stickPointer !== e.pointerId) return;
      stickPointer = null;
      controls.touchSteer = 0;
      knob.style.transform = 'translate(0px, 0px)';
      stick.classList.remove('active');
    }
    if (stick) {
      stick.addEventListener('pointerdown', e => {
        e.preventDefault();
        stickPointer = e.pointerId;
        const rect = stick.getBoundingClientRect();
        center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        stick.classList.add('active');
        stick.setPointerCapture(e.pointerId);
        stickMove(e);
      });
      stick.addEventListener('pointermove', stickMove);
      stick.addEventListener('pointerup', stickEnd);
      stick.addEventListener('pointercancel', stickEnd);
      stick.addEventListener('lostpointercapture', stickEnd);
    }

    function hold(id, key) {
      const el = $(id);
      if (!el) return;
      const on = e => {
        e.preventDefault();
        controls[key] = true;
        el.classList.add('active');
        if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
      };
      const off = e => {
        if (e) e.preventDefault();
        controls[key] = false;
        el.classList.remove('active');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('lostpointercapture', off);
      el.addEventListener('contextmenu', e => e.preventDefault());
    }
    hold('gas', 'touchThrottle');
    hold('brake', 'touchBrake');

    $('start-btn').addEventListener('click', startGame);
    $('btn-cam').addEventListener('click', toggleCamera);
    $('btn-reset').addEventListener('click', resetToTrail);
    $('btn-help').addEventListener('click', openIntro);
    $('btn-restart').addEventListener('click', restartLap);
    $('btn-full').addEventListener('click', () => {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        root.requestFullscreen().then(() => {
          try {
            if (screen.orientation && screen.orientation.lock) {
              const p = screen.orientation.lock('landscape');
              if (p && p.catch) p.catch(() => {});
            }
          } catch (e) {}
        }).catch(() => {});
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    });

    $('intro-close') && $('intro-close').addEventListener('click', startGame);
  }

  // ------------------------------------------------------------------
  // Loop
  // ------------------------------------------------------------------
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.min((now - last) / 1000, 0.05);
    last = now;
    const dt = raw > 0 ? raw : 1 / 60;
    frameCount++;

    if (ready) {
      if (gameStarted && !introOpen && !document.hidden) {
        C.stepBike(world, state, readInput(), dt);
        C.updateProgress(world, state, dt);

        if (state.justFinished) {
          state.justFinished = false;
          const lap = state.lastLap;
          const record = Math.abs(lap - state.bestLap) < 1e-6;
          showToast(record ? 'NOVO RECORDE' : 'VOLTA CONCLUÍDA', 'Tempo ' + fmtTime(lap), 3200);
          if (record) {
            try { localStorage.setItem(BEST_KEY, String(lap)); } catch (e) {}
          }
          updateIntroBest();
        }
        if (state.checkpointFlash) {
          const n = state.checkpointFlash;
          state.checkpointFlash = 0;
          showToast('CHECKPOINT ' + n + '/' + world.checkpoints.length, 'Continue pela trilha', 1400);
        }
        if (state.landImpact > 2.2) {
          view.shake = Math.min(0.42, state.landImpact * 0.035);
          spawnDust(Math.min(16, Math.round(state.landImpact * 2.4)), true);
        }
        state.landImpact = 0;

        if (Math.abs(state.x) > world.half - 28 || Math.abs(state.z) > world.half - 28) {
          C.resetBike(world, state, true);
          view.initialized = false;
          showToast('FORA DO MAPA', 'Voltando para a largada');
        }
      }

      updateBikeVisual(dt);
      updateDust(dt);
      updateCamera(dt);
      updateSun();
      if (frameCount % 4 === 0) updateHUD();
      renderer.render(scene, camera);
    }
  }

  // ------------------------------------------------------------------
  // Carregamento
  // ------------------------------------------------------------------
  function loadBest() {
    try {
      const v = parseFloat(localStorage.getItem(BEST_KEY));
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  function boot() {
    try {
      world = C.createWorld();
      buildScene();
      buildTerrain();
      buildTrailRibbon();
      buildScenery();
      buildGatesAndMud();
      buildBike();
      buildDust();
      setupMinimap();

      state = C.createBikeState(world);
      state.bestLap = loadBest();
      updateIntroBest();

      if (IS_TOUCH) document.body.classList.add('touch');
      bindInput();
      ready = true;
      $('loading').classList.remove('show');
      $('intro').classList.add('show');
      $('start-btn').disabled = false;
      $('start-btn').textContent = '▶ PILOTAR';
      updateBikeVisual(0.016);
      updateCamera(0.016);
      last = performance.now();
      requestAnimationFrame(frame);
    } catch (err) {
      console.error(err);
      fatal('Não foi possível montar a trilha: ' + (err && err.message ? err.message : 'erro desconhecido'));
      const loading = $('loading');
      if (loading) loading.classList.remove('show');
    }
  }

  // Dá tempo do navegador pintar a tela de carregamento antes de gerar o mundo.
  setTimeout(boot, 40);

  // Exposição mínima para depuração no console.
  window.VYRKAL = {
    get world() { return world; },
    get state() { return state; },
    get scene() { return scene; },
    get renderer() { return renderer; }
  };
})();
