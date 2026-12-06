// Geometrias procedurais: tubos, rodas com cravos, raios, coroa, corrente e mola.
(function () {
  const UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const Geo = {};

  function formaRetangular(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  Geo.caixa = function (w, h, d, r, bisel = 0.004) {
    const b = Math.min(bisel, d * 0.4);
    const rr = Math.max(0.0005, Math.min(r, w / 2, h / 2) - b);
    const g = new THREE.ExtrudeGeometry(formaRetangular(w - 2 * b, h - 2 * b, rr), {
      depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 6,
    });
    g.translate(0, 0, -(d - 2 * b) / 2);
    return g;
  };

  Geo.faixaArco = function (ri, ro, a0, a1, prof) {
    const s = new THREE.Shape();
    s.moveTo(ro * Math.cos(a0), ro * Math.sin(a0));
    s.absarc(0, 0, ro, a0, a1, false);
    s.lineTo(ri * Math.cos(a1), ri * Math.sin(a1));
    s.absarc(0, 0, ri, a1, a0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: false, curveSegments: 48 });
    g.translate(0, 0, -prof / 2);
    return g;
  };

  Geo.tubo = function (pontos, raio, mat) {
    const g = new THREE.Group();
    const curva = new THREE.CatmullRomCurve3(pontos.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curva, pontos.length * 12, raio, 10, false), mat);
    m.castShadow = true;
    g.add(m);
    const sg = new THREE.SphereGeometry(raio * 1.18, 10, 8);
    pontos.forEach(p => {
      const s = new THREE.Mesh(sg, mat);
      s.position.set(p[0], p[1], p[2]);
      s.castShadow = true;
      g.add(s);
    });
    return g;
  };

  Geo.cilindroEntre = function (a, b, raio, mat) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A), L = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 1, 16), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    m.scale.set(1, L, 1);
    m.castShadow = true;
    return m;
  };

  Geo.instancias = function (geo, mat, itens) {
    const im = new THREE.InstancedMesh(geo, mat, itens.length);
    itens.forEach((it, i) => {
      dummy.position.set(it.p[0], it.p[1], it.p[2]);
      if (it.q) dummy.quaternion.copy(it.q);
      else if (it.e) dummy.rotation.set(it.e[0], it.e[1], it.e[2]);
      else dummy.quaternion.identity();
      dummy.scale.set(...(it.s || [1, 1, 1]));
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    return im;
  };

  Geo.parafusos = function (lista, mat) {
    return Geo.instancias(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 6), mat, lista);
  };

  Geo.pneu = function (raioExt, largura, mats) {
    const tr = largura / 2, R = raioExt - tr;
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.TorusGeometry(R, tr, 28, 140), mats.borracha);
    corpo.castShadow = true; corpo.receiveShadow = true;
    g.add(corpo);
    const itens = [], K = 72, phis = [-0.9, -0.45, 0, 0.45, 0.9];
    phis.forEach((phi, c) => {
      const cp = Math.cos(phi), sp = Math.sin(phi);
      for (let k = 0; k < K; k++) {
        const th = (k + (c % 2) * 0.5) * (Math.PI * 2 / K);
        const ct = Math.cos(th), st = Math.sin(th);
        const n = new THREE.Vector3(cp * ct, cp * st, sp);
        itens.push({
          p: [(R + tr * cp) * ct, (R + tr * cp) * st, tr * sp],
          q: new THREE.Quaternion().setFromUnitVectors(UP, n),
        });
      }
    });
    g.add(Geo.instancias(new THREE.BoxGeometry(0.016, 0.03, 0.02).translate(0, 0.015, 0), mats.cravo, itens));
    return g;
  };

  Geo.aro = function (raioAro, mat) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(raioAro + 0.010, 0.011, 10, 120), mat);
    m.scale.z = 2.2;
    m.castShadow = true;
    return m;
  };

  Geo.raios = function (raioAro, raioCubo, N, mat) {
    const g = new THREE.Group();
    const cil = new THREE.CylinderGeometry(0.0025, 0.0025, 1, 4);
    const rimR = raioAro + 0.005;
    for (let k = 0; k < N; k++) {
      const a = k * Math.PI * 2 / N, lace = 0.14, side = k % 2 ? 0.014 : -0.014;
      const hub = new THREE.Vector3(Math.cos(a) * raioCubo, Math.sin(a) * raioCubo, side);
      const rim = new THREE.Vector3(Math.cos(a + lace) * rimR, Math.sin(a + lace) * rimR, side * 0.3);
      const dir = rim.clone().sub(hub), len = dir.length();
      const m = new THREE.Mesh(cil, mat);
      m.scale.set(1, len, 1);
      m.position.copy(hub).add(rim).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, dir.normalize());
      g.add(m);
    }
    return g;
  };

  Geo.cubo = function (mat) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 20).rotateX(Math.PI / 2), mat));
    [-0.03, 0.03].forEach(z => {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 24).rotateX(Math.PI / 2), mat);
      f.position.z = z;
      g.add(f);
    });
    return g;
  };

  Geo.disco = function (rint, rext, mat, z) {
    const m = new THREE.Mesh(new THREE.RingGeometry(rint, rext, 72, 1), mat);
    m.position.z = z;
    m.castShadow = true;
    return m;
  };

  Geo.coroa = function (dentes, raio, mat) {
    const g = new THREE.Group();
    const placa = new THREE.Mesh(new THREE.RingGeometry(raio * 0.72, raio * 0.94, 72), mat);
    placa.castShadow = true;
    g.add(placa);
    const itens = [];
    for (let k = 0; k < dentes; k++) {
      const th = k * Math.PI * 2 / dentes;
      itens.push({ p: [Math.cos(th) * raio, Math.sin(th) * raio, 0], e: [0, 0, th - Math.PI / 2] });
    }
    g.add(Geo.instancias(new THREE.BoxGeometry(0.007, 0.009, 0.007).translate(0, 0.0045, 0), mat, itens));
    return g;
  };

  Geo.cilindroAletado = function (raio, altura, fileiras, matCil, matAleta) {
    const g = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, altura, 32), matCil);
    corpo.castShadow = true;
    g.add(corpo);
    const N = 24, itens = [];
    for (let f = 0; f < fileiras; f++) {
      const y = -altura / 2 + altura * (f + 0.5) / fileiras;
      for (let k = 0; k < N; k++) {
        const th = k * Math.PI * 2 / N;
        itens.push({ p: [Math.cos(th) * (raio + 0.006), y, Math.sin(th) * (raio + 0.006)], e: [0, -th, 0] });
      }
    }
    g.add(Geo.instancias(new THREE.BoxGeometry(0.012, 0.007, 0.02), matAleta, itens));
    return g;
  };

  Geo.caminhoCorrente = function (c1, r1, c2, r2) {
    const dy = c2[0] - c1[0], dz = c2[1] - c1[1], d = Math.hypot(dy, dz);
    const uy = dy / d, uz = dz / d, py = -uz, pz = uy;
    const k = (r1 - r2) / d, s = Math.sqrt(1 - k * k);
    const nA = [uy * k + py * s, uz * k + pz * s], nB = [uy * k - py * s, uz * k - pz * s];
    const top = nA[0] >= nB[0] ? nA : nB, bot = top === nA ? nB : nA;
    const ang = n => Math.atan2(n[1], n[0]);
    const arco = (C, r, a0, a1, S) => {
      while (a1 >= a0) a1 -= Math.PI * 2;
      const o = [];
      for (let i = 0; i <= S; i++) {
        const a = a0 + (a1 - a0) * i / S;
        o.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]);
      }
      return o;
    };
    const pts = [...arco(c2, r2, ang(top), ang(bot), 48), ...arco(c1, r1, ang(bot), ang(top), 32)];
    pts.push(pts[0]);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, total: cum[cum.length - 1] };
  };

  function localizar(cum, s) {
    let lo = 0, hi = cum.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  Geo.posicionaElos = function (malha, deslocamento) {
    const { caminho, x, passo, N } = malha.userData;
    const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < N; i++) {
      const s = (((i * passo + deslocamento) % caminho.total) + caminho.total) % caminho.total;
      const k = localizar(caminho.cum, s);
      const a = caminho.pts[k], b = caminho.pts[k + 1];
      const L = (caminho.cum[k + 1] - caminho.cum[k]) || 1;
      const t = (s - caminho.cum[k]) / L;
      const py = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
      X.set(0, (b[0] - a[0]) / L, (b[1] - a[1]) / L);
      Y.crossVectors(Z, X);
      m.makeBasis(X, Y, Z);
      m.setPosition(x, py, pz);
      malha.setMatrixAt(i, m);
    }
    malha.instanceMatrix.needsUpdate = true;
  };

  Geo.corrente = function (caminho, x, passo, mat) {
    const N = Math.round(caminho.total / passo);
    const elo = new THREE.TorusGeometry(0.0055, 0.0016, 6, 12).scale(1.5, 1, 1);
    const malha = new THREE.InstancedMesh(elo, mat, N);
    malha.castShadow = true;
    malha.name = 'Corrente';
    malha.userData = { caminho, x, passo, N };
    Geo.posicionaElos(malha, 0);
    return malha;
  };

  class Helice extends THREE.Curve {
    constructor(raio, passo, voltas) { super(); this.raio = raio; this.passo = passo; this.voltas = voltas; }
    getPoint(t, alvo = new THREE.Vector3()) {
      const a = t * this.voltas * Math.PI * 2;
      return alvo.set(this.raio * Math.cos(a), t * this.passo, this.raio * Math.sin(a));
    }
  }
  Geo.mola = function (raio, passo, voltas, espessura, mat) {
    return new THREE.Mesh(new THREE.TubeGeometry(new Helice(raio, passo, voltas), 200, espessura, 6, false), mat);
  };

  window.CRF250FGeometry = Geo;
})();
