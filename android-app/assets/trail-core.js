// VYRKAL · núcleo da trilha off-road
// Terreno, percurso, superfícies, física da moto e voltas.
// Sem Three.js e sem DOM: roda no navegador e no Node (testes).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TrailCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const WORLD_HALF = 700;
  const TRACK_HALF_WIDTH = 3.4;
  const TRACK_BLEND = 13;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    if (a === b) return x < a ? 0 : 1;
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function makeRandom(seed) {
    let s = (seed >>> 0) || 1;
    return function random() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makePerlin(seed) {
    const perm = new Uint8Array(512);
    const p = Array.from({ length: 256 }, (_, i) => i);
    let s = (seed >>> 0) || 1337;
    for (let i = 255; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const val = i => perm[i] / 127.5 - 1;
    // Ruído de valor suave e limitado a [-1, 1]. Evita picos enormes no relevo.
    return function perlin(x, y) {
      const xf = Math.floor(x), yf = Math.floor(y);
      const X = xf & 255, Y = yf & 255;
      const fx = x - xf, fy = y - yf;
      const u = fade(fx), v = fade(fy);
      const aa = val(perm[X] + Y), ba = val(perm[X + 1] + Y);
      const ab = val(perm[X] + Y + 1), bb = val(perm[X + 1] + Y + 1);
      return lerp(
        lerp(aa, ba, u),
        lerp(ab, bb, u),
        v
      );
    };
  }

  // Superfícies: nome, cor, aderência, resistência ao rolamento e velocidade máxima.
  const SURFACES = {
    terra:    { id: 'terra',    nome: 'Terra batida',      cor: '#8a5f37', mu: 0.78, rr: 0.030, vmax: 95 },
    cascalho: { id: 'cascalho', nome: 'Cascalho',          cor: '#a09582', mu: 0.62, rr: 0.048, vmax: 78 },
    pedras:   { id: 'pedras',   nome: 'Pedras soltas',     cor: '#74787b', mu: 0.56, rr: 0.065, vmax: 52 },
    areia:    { id: 'areia',    nome: 'Areia',             cor: '#c6a565', mu: 0.48, rr: 0.100, vmax: 50 },
    grama:    { id: 'grama',    nome: 'Grama',             cor: '#618b3f', mu: 0.66, rr: 0.047, vmax: 64 },
    lama:     { id: 'lama',     nome: 'Lama',              cor: '#4a3423', mu: 0.30, rr: 0.120, vmax: 38 },
    asfalto:  { id: 'asfalto',  nome: 'Asfalto',           cor: '#50545b', mu: 0.94, rr: 0.012, vmax: 130 }
  };

  // Frações do percurso. A pista é um circuito fechado.
  const SECTIONS = [
    [0.00, 0.11, 'terra'],
    [0.11, 0.21, 'cascalho'],
    [0.21, 0.33, 'terra'],
    [0.33, 0.41, 'pedras'],
    [0.41, 0.52, 'terra'],
    [0.52, 0.61, 'cascalho'],
    [0.61, 0.74, 'terra'],
    [0.74, 0.81, 'pedras'],
    [0.81, 0.93, 'terra'],
    [0.93, 1.00, 'cascalho']
  ];

  // Pontos de controle do circuito (x, z em metros).
  // Desenhado à mão para render curvas amplas, duas sequências técnicas e retas.
  const WAYPOINTS = [
    [-20, 320], [80, 332], [172, 292], [222, 222], [208, 150],
    [268, 108], [330, 48], [344, -52], [300, -152], [238, -202],
    [250, -282], [180, -334], [80, -352], [-20, -334], [-112, -302],
    [-160, -242], [-232, -232], [-302, -162], [-332, -62], [-320, 42],
    [-350, 132], [-310, 212], [-242, 262], [-172, 322]
  ];

  const CHECKPOINT_FRACTIONS = [0.14, 0.30, 0.45, 0.60, 0.76, 0.90];

  function rawHeightFactory(perlin) {
    return function rawHeight(x, z) {
      let h = 0;
      h += perlin(x * 0.0021 + 11.3, z * 0.0021 - 7.7) * 34;
      h += perlin(x * 0.0058 - 4.1, z * 0.0058 + 2.3) * 11;
      h += perlin(x * 0.016 + 19.0, z * 0.016 - 12.0) * 3.1;
      h += perlin(x * 0.045 - 8.0, z * 0.045 + 5.0) * 0.55;

      // Bacia de montanhas nas bordas, para fechar o mapa sem paredes invisíveis.
      const d = Math.hypot(x, z) / WORLD_HALF;
      const edge = smoothstep(0.68, 1.02, d);
      h += edge * edge * (70 + 40 * perlin(x * 0.004, z * 0.004));
      return h - 6;
    };
  }

  function catmullRomClosed(points, spacing) {
    const out = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(6, Math.ceil(seg / spacing));
      for (let k = 0; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        out.push([x, z]);
      }
    }
    out.push(out[0].slice());
    return out;
  }

  function createWorld(options) {
    options = options || {};
    const seed = options.seed == null ? 20260701 : options.seed;
    const perlin = makePerlin(seed);
    const rawHeight = rawHeightFactory(perlin);

    const track = catmullRomClosed(WAYPOINTS, options.trackSpacing || 2.0);
    const n = track.length - 1;
    const cum = new Float64Array(track.length);
    for (let i = 1; i < track.length; i++) {
      cum[i] = cum[i - 1] + Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]);
    }
    const trackLength = cum[cum.length - 1];

    // Altura da pista: média móvel circular do terreno. Isso cria uma trilha
    // suave, sem sumir nos vales nem escalar cada pedra do relevo.
    let ys = new Float64Array(track.length);
    for (let i = 0; i < track.length; i++) ys[i] = rawHeight(track[i][0], track[i][1]);
    for (let pass = 0; pass < 3; pass++) {
      const src = ys.slice();
      const R = 7;
      for (let i = 0; i < n; i++) {
        let sum = 0, count = 0;
        for (let k = -R; k <= R; k++) {
          sum += src[(i + k + n) % n];
          count++;
        }
        ys[i] = sum / count;
      }
      ys[n] = ys[0];
    }

    // Lombadas de salto: sobem rápido e terminam numa queda curta.
    const JUMPS = [
      { f: 0.255, h: 1.45, up: 8, down: 4.5 },
      { f: 0.575, h: 1.65, up: 9, down: 5.0 },
      { f: 0.845, h: 1.20, up: 7, down: 4.0 }
    ];
    const jumpAt = s => {
      let add = 0;
      for (const j of JUMPS) {
        const center = j.f * trackLength;
        let d = s - center;
        if (d > trackLength / 2) d -= trackLength;
        if (d < -trackLength / 2) d += trackLength;
        if (d >= -j.up && d <= j.down) {
          add += d < 0
            ? j.h * smoothstep(-j.up, 0, d)
            : j.h * (1 - smoothstep(0, j.down, d));
        }
      }
      return add;
    };
    for (let i = 0; i < n; i++) ys[i] += jumpAt(cum[i]);
    ys[n] = ys[0];

    function trackPointAt(s) {
      s = ((s % trackLength) + trackLength) % trackLength;
      let lo = 0, hi = n - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cum[mid] <= s) lo = mid; else hi = mid - 1;
      }
      const i = Math.min(lo, n - 1);
      const a = track[i], b = track[i + 1];
      const seg = cum[i + 1] - cum[i] || 1;
      const t = clamp((s - cum[i]) / seg, 0, 1);
      const tx0 = b[0] - a[0], tz0 = b[1] - a[1];
      const tl = Math.hypot(tx0, tz0) || 1;
      return {
        x: lerp(a[0], b[0], t),
        z: lerp(a[1], b[1], t),
        y: lerp(ys[i], ys[i + 1], t),
        tx: tx0 / tl,
        tz: tz0 / tl,
        s
      };
    }

    // Distância até a trilha com duas passadas: varredura espaçada e refino.
    // Também devolve o "s" (progresso) projetado no segmento mais próximo.
    function nearestTrack(x, z) {
      let best = Infinity, bi = 0;
      for (let i = 0; i < n; i += 4) {
        const dx = track[i][0] - x, dz = track[i][1] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; }
      }
      const from = Math.max(0, bi - 7);
      const to = Math.min(n - 1, bi + 7);
      for (let i = from; i <= to; i++) {
        const dx = track[i][0] - x, dz = track[i][1] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; }
      }

      let bestD2 = Infinity;
      let out = null;
      const k0 = Math.max(0, bi - 1), k1 = Math.min(n - 1, bi + 1);
      for (let k = k0; k <= k1; k++) {
        const a = track[k], b = track[k + 1];
        const ax = a[0], az = a[1];
        const bx = b[0], bz = b[1];
        const vx = bx - ax, vz = bz - az;
        const len2 = vx * vx + vz * vz || 1;
        const t = clamp(((x - ax) * vx + (z - az) * vz) / len2, 0, 1);
        const px = ax + vx * t, pz = az + vz * t;
        const dx = x - px, dz = z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          const tl = Math.sqrt(len2);
          out = {
            x: px, z: pz,
            y: lerp(ys[k], ys[k + 1], t),
            dist: Math.sqrt(d2),
            s: lerp(cum[k], cum[k + 1], t),
            tx: vx / tl,
            tz: vz / tl,
            index: k
          };
        }
      }
      return out;
    }

    // Zonas de lama: depressões rasas e poças no meio da trilha.
    const mudZones = [
      { f: 0.16, r: 21, depth: 0.24, seed: 3.1 },
      { f: 0.44, r: 24, depth: 0.26, seed: 8.7 },
      { f: 0.705, r: 19, depth: 0.21, seed: 14.2 },
      { f: 0.895, r: 22, depth: 0.25, seed: 21.6 }
    ].map((m, i) => {
      const p = trackPointAt(m.f * trackLength);
      return {
        index: i,
        x: p.x, z: p.z,
        y: p.y,
        r: m.r,
        depth: m.depth,
        seed: m.seed,
        tx: p.tx, tz: p.tz
      };
    });

    function mudAt(x, z) {
      let best = 0;
      for (const m of mudZones) {
        const dx = x - m.x, dz = z - m.z;
        const d = Math.hypot(dx, dz);
        if (d < m.r) {
          const wobble = 1 + 0.12 * perlin(x * 0.06 + m.seed, z * 0.06 - m.seed);
          const w = 1 - smoothstep(m.r * 0.45, m.r * wobble, d);
          if (w > best) best = w;
        }
      }
      return best;
    }

    function baseHeightAt(x, z) {
      const nt = nearestTrack(x, z);
      const w = 1 - smoothstep(TRACK_HALF_WIDTH, TRACK_HALF_WIDTH + TRACK_BLEND, nt.dist);
      let h = rawHeight(x, z) * (1 - w) + nt.y * w;
      if (nt.dist < TRACK_HALF_WIDTH + 5) {
        // Leve rebaixo sob a fita de terra: evita z-fighting e dá aparência de sulco.
        h -= 0.07 * (1 - smoothstep(TRACK_HALF_WIDTH, TRACK_HALF_WIDTH + 5, nt.dist));
      }
      return h;
    }

    function heightAt(x, z) {
      let h = baseHeightAt(x, z);
      const mud = mudAt(x, z);
      if (mud > 0) {
        let depth = 0;
        for (const m of mudZones) {
          const d = Math.hypot(x - m.x, z - m.z);
          if (d < m.r) {
            const w = 1 - smoothstep(m.r * 0.45, m.r, d);
            if (w > 0 && w * m.depth > depth) depth = w * m.depth;
          }
        }
        h -= depth;
      }
      return h;
    }

    function normalAt(x, z) {
      const e = 0.9;
      const hl = heightAt(x - e, z), hr = heightAt(x + e, z);
      const hb = heightAt(x, z - e), hf = heightAt(x, z + e);
      const nx = (hl - hr) / (2 * e), nz = (hb - hf) / (2 * e);
      const len = Math.sqrt(nx * nx + 1 + nz * nz);
      return { x: nx / len, y: 1 / len, z: nz / len };
    }

    function sectionAt(f) {
      f = ((f % 1) + 1) % 1;
      for (const s of SECTIONS) if (f >= s[0] && f < s[1]) return s[2];
      return 'terra';
    }

    function classify(x, z, ny) {
      if (mudAt(x, z) > 0.42) return 'lama';
      const nt = nearestTrack(x, z);
      if (nt.dist < TRACK_HALF_WIDTH + 1.1) {
        return sectionAt(nt.s / trackLength);
      }
      const slope = ny == null ? normalAt(x, z).y : ny;
      if (slope < 0.57) return 'pedras';
      const p = perlin(x * 0.0065 + 90, z * 0.0065 - 30);
      if (p > 0.34) return 'areia';
      if (p > 0.02) return 'grama';
      if (p > -0.24) return 'terra';
      return 'cascalho';
    }

    function surfaceAt(x, z) {
      const mud = mudAt(x, z);
      let key;
      if (mud > 0.42) {
        key = 'lama';
      } else {
        const nt = nearestTrack(x, z);
        if (nt.dist < TRACK_HALF_WIDTH + 1.1) {
          key = sectionAt(nt.s / trackLength);
        } else {
          key = classify(x, z);
        }
      }
      const base = SURFACES[key] || SURFACES.terra;
      return { id: base.id, nome: base.nome, cor: base.cor, mu: base.mu, rr: base.rr, vmax: base.vmax, mud };
    }

    const checkpoints = CHECKPOINT_FRACTIONS.map((f, i) => {
      const p = trackPointAt(f * trackLength);
      return {
        index: i + 1,
        fraction: f,
        x: p.x, z: p.z, y: p.y,
        tx: p.tx, tz: p.tz,
        radius: 15
      };
    });

    const startLine = trackPointAt(0);
    const startPoint = trackPointAt(trackLength - 7);
    const totalLength = trackLength;

    // Amostras prontas para o renderizador.
    const trackSamples = [];
    for (let i = 0; i < n; i += 2) {
      const p = trackPointAt(cum[i]);
      trackSamples.push({ x: p.x, z: p.z, y: p.y, s: cum[i], tx: p.tx, tz: p.tz });
    }

    return {
      seed,
      half: WORLD_HALF,
      trackHalfWidth: TRACK_HALF_WIDTH,
      trackBlend: TRACK_BLEND,
      trackLength,
      trackSamples,
      waypoints: WAYPOINTS,
      sections: SECTIONS,
      surfaces: SURFACES,
      checkpoints,
      startLine,
      startPoint,
      mudZones,
      rawHeight,
      nearestTrack,
      heightAt,
      normalAt,
      mudAt,
      sectionAt,
      classify,
      surfaceAt,
      trackPointAt,
      perlin
    };
  }

  function createBikeState(world) {
    const p = world.startPoint;
    return {
      x: p.x,
      z: p.z,
      y: world.heightAt(p.x, p.z),
      yaw: Math.atan2(p.tx, p.tz),
      speed: 0,
      vy: 0,
      steer: 0,
      airborne: false,
      grade: 0,
      lastGrade: 0,
      climb: 0,
      susp: 0.02,
      suspVel: 0,
      mud: 0,
      wheelSpin: 0,
      distance: 0,
      longAccel: 0,
      mudSplash: 0,
      landImpact: 0,
      running: false,
      lap: 0,
      lapTime: 0,
      lastLap: 0,
      bestLap: 0,
      nextCp: 0,
      trackS: world.trackLength - 7,
      trackDist: 0,
      offTrack: false,
      justFinished: false,
      checkpointFlash: 0,
      surface: 'terra'
    };
  }

  function stepOnce(world, s, input, dt) {
    const throttle = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const steerIn = clamp(input.steer || 0, -1, 1);

    if (!s.running && (throttle || brake || Math.abs(steerIn) > 0.15)) {
      s.running = true;
    }

    const surf = world.surfaceAt(s.x, s.z);
    s.surface = surf.id;
    s.steer += (steerIn - s.steer) * Math.min(1, dt * 9);

    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);

    // Inclinação no sentido da marcha (positiva = subindo).
    const probe = 1.4;
    const hF = world.heightAt(s.x + fx * probe, s.z + fz * probe);
    const hB = world.heightAt(s.x - fx * probe, s.z - fz * probe);
    const grade = (hF - hB) / (2 * probe);
    s.grade = grade;

    const prevSpeed = s.speed;
    let accel = 0;

    if (!s.airborne) {
      const vmax = surf.vmax / 3.6;
      const vAbs = Math.abs(s.speed);

      if (throttle) {
        const curve = Math.max(0, 1 - Math.pow(Math.min(vAbs / vmax, 1), 2));
        accel += 8.6 * curve * (0.55 + 0.45 * surf.mu) * (1 - 0.38 * s.mud);
      }
      if (brake) {
        if (s.speed > 0.6) accel -= 11.0 * (0.45 + surf.mu * 0.65);
        else if (s.speed > -4.6) accel -= 3.4;
        else s.speed = -4.6;
      }

      // Rolamento, arrasto e atoleiro.
      if (vAbs > 0.04) {
        accel -= Math.sign(s.speed) * surf.rr * 9.81;
        accel -= Math.sign(s.speed) * s.mud * 1.15;
      }
      accel -= 0.0032 * s.speed * vAbs;
      accel += -9.81 * grade / Math.sqrt(1 + grade * grade) * 0.92;

      s.speed += accel * dt;
      const limit = vmax * 1.06;
      s.speed = clamp(s.speed, -4.8, limit);
      if (!throttle && !brake && Math.abs(s.speed) < 0.12) s.speed = 0;

      // Acúmulo e secagem da lama no corpo da moto.
      if (surf.mud > 0.35) {
        s.mud = clamp(s.mud + dt * (0.38 + surf.mud * 0.45), 0, 1);
        s.mudSplash = Math.max(s.mudSplash, surf.mud);
      } else {
        s.mud = clamp(s.mud - dt * 0.055, 0, 1);
      }

      // Direção: mais ágil em baixa, estável em alta; lama reduz a aderência.
      const speedFactor = smoothstep(0.3, 4.5, Math.abs(s.speed)) *
        (1 - 0.28 * clamp(Math.abs(s.speed) / 30, 0, 1));
      const gripTurn = 0.55 + surf.mu * 0.62;
      const turnRate = s.steer * 1.28 * speedFactor * gripTurn;
      s.yaw -= turnRate * dt * (s.speed < -0.2 ? -1 : 1);
    } else {
      // No ar: sem motor, apenas um pouco de controle de atitude.
      const speedFactor = smoothstep(0.3, 4.5, Math.abs(s.speed));
      s.yaw -= s.steer * 0.42 * speedFactor * dt;
      s.speed -= 0.0009 * s.speed * Math.abs(s.speed) * dt;
      s.mud = clamp(s.mud - dt * 0.03, 0, 1);
    }

    s.longAccel = (s.speed - prevSpeed) / dt;
    s.wheelSpin += s.speed * dt;
    s.distance += Math.max(0, s.speed) * dt;

    s.x += Math.sin(s.yaw) * s.speed * dt;
    s.z += Math.cos(s.yaw) * s.speed * dt;

    const ground = world.heightAt(s.x, s.z);

    if (!s.airborne) {
      const checkAhead = Math.max(3.5, Math.abs(s.speed) * 0.32);
      const ahead = world.heightAt(
        s.x + Math.sin(s.yaw) * checkAhead,
        s.z + Math.cos(s.yaw) * checkAhead
      );
      s.climb = Math.max(grade, (s.climb || 0) * 0.88);
      const crest = s.climb > 0.035 && grade < 0.02 &&
        ahead < ground - 0.38 && Math.abs(s.speed) > 8;
      if (crest) {
        s.airborne = true;
        s.vy = Math.max(0.7, s.climb * Math.abs(s.speed) * 1.18);
        s.climb = 0;
        s.y += s.vy * dt;
      } else {
        s.y = ground;
        s.lastGrade = grade;
      }
    }

    if (s.airborne) {
      s.vy -= 9.81 * dt;
      s.y += s.vy * dt;
      if (s.y <= ground) {
        const impact = Math.max(0, -s.vy);
        s.y = ground;
        s.airborne = false;
        s.vy = 0;
        s.lastGrade = 0;
        s.climb = 0;
        s.landImpact = Math.max(s.landImpact, impact);
        s.suspVel -= Math.min(7, impact * 0.42);
      }
    }

    // Curso da suspensão (visual): mola amortecida.
    const targetSusp = 0.02 + clamp(Math.abs(grade) * 0.05, 0, 0.045);
    s.suspVel += ((targetSusp - s.susp) * 125 - s.suspVel * 15) * dt;
    s.susp = clamp(s.susp + s.suspVel * dt, 0, 0.285);

    if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.speed)) {
      s.x = world.startPoint.x;
      s.z = world.startPoint.z;
      s.y = world.heightAt(s.x, s.z);
      s.speed = 0;
      s.vy = 0;
      s.steer = 0;
      s.airborne = false;
    }
  }

  function stepBike(world, s, input, dt) {
    dt = clamp(dt || 0, 0, 0.05);
    if (dt <= 0) return s;
    let remaining = dt;
    while (remaining > 0.00001) {
      const h = Math.min(remaining, 1 / 60);
      stepOnce(world, s, input, h);
      remaining -= h;
    }
    return s;
  }

  function updateProgress(world, s, dt) {
    if (s.running) s.lapTime += dt;

    const nt = world.nearestTrack(s.x, s.z);
    s.trackS = nt.s;
    s.trackDist = nt.dist;
    s.offTrack = nt.dist > world.trackHalfWidth + 2.5;

    if (!s.running) return;

    if (s.nextCp < world.checkpoints.length) {
      const cp = world.checkpoints[s.nextCp];
      if (Math.hypot(s.x - cp.x, s.z - cp.z) < cp.radius) {
        s.nextCp++;
        s.checkpointFlash = cp.index;
      }
      return;
    }

    const st = world.startLine;
    if (Math.hypot(s.x - st.x, s.z - st.z) < 15) {
      s.justFinished = true;
      s.lastLap = s.lapTime;
      s.bestLap = s.bestLap > 0 ? Math.min(s.bestLap, s.lapTime) : s.lapTime;
      s.lap++;
      s.lapTime = 0;
      s.nextCp = 0;
    }
  }

  function resetBike(world, s, toStart) {
    const p = toStart ? world.startPoint : world.trackPointAt(s.trackS || 0);
    s.x = p.x;
    s.z = p.z;
    s.y = world.heightAt(p.x, p.z);
    s.yaw = Math.atan2(p.tx, p.tz);
    s.speed = 0;
    s.vy = 0;
    s.steer = 0;
    s.airborne = false;
    s.grade = 0;
    s.lastGrade = 0;
    s.climb = 0;
    s.susp = 0.02;
    s.suspVel = 0;
    s.wheelSpin = 0;
    s.landImpact = 0;
    s.mud = Math.min(s.mud, 0.35);
    return s;
  }

  return {
    WORLD_HALF,
    TRACK_HALF_WIDTH,
    TRACK_BLEND,
    SURFACES,
    SECTIONS,
    WAYPOINTS,
    CHECKPOINT_FRACTIONS,
    clamp,
    lerp,
    smoothstep,
    makeRandom,
    makePerlin,
    createWorld,
    createBikeState,
    stepBike,
    updateProgress,
    resetBike
  };
});
