// Biblioteca de motos procedurais com configurações reais e painel.
(function () {
  const M = {
    preto: new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.7, metalness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bfc7, roughness: 0.35, metalness: 0.9 }),
    motor: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.55, metalness: 0.7 }),
    borracha: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.95 }),
    escap: new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.4, metalness: 0.85 }),
    farol: new THREE.MeshStandardMaterial({ color: 0xfff4cc, emissive: 0x332200, roughness: 0.2 }),
    lanterna: new THREE.MeshStandardMaterial({ color: 0x8a0000, emissive: 0x330000 }),
  };

  function caixa(w, h, d, r, mat) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -d / 2);
    const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
  }
  function tubo(pontos, raio, mat) {
    const g = new THREE.Group();
    const c = new THREE.CatmullRomCurve3(pontos.map(p => new THREE.Vector3(...p)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(c, pontos.length * 10, raio, 10, false), mat);
    m.castShadow = true; g.add(m);
    return g;
  }

  // Roda com eixo em X (rolagem correta)
  function roda(raioAro, largura, matAro, raioDisco) {
    const g = new THREE.Group();      // externo: posição
    const spin = new THREE.Group();   // interno: gira ao rolar
    g.add(spin);
    const pneu = new THREE.Mesh(new THREE.TorusGeometry(raioAro + 0.03, largura / 2, 16, 40), M.borracha);
    pneu.castShadow = true; spin.add(pneu);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(raioAro, 0.016, 10, 40), matAro);
    aro.scale.z = 1.9; spin.add(aro);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.055, raioAro * 0.9, 0.032), matAro);
      r.position.set(Math.cos(a) * raioAro * 0.45, Math.sin(a) * raioAro * 0.45, 0);
      r.rotation.z = a - Math.PI / 2; spin.add(r);
    }
    const cubo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 16).rotateZ(Math.PI / 2), matAro);
    spin.add(cubo);
    if (raioDisco) {
      const d = new THREE.Mesh(new THREE.RingGeometry(raioDisco * 0.7, raioDisco, 40), M.metal);
      d.position.x = -0.07; d.rotation.y = Math.PI / 2; spin.add(d);
    }
    spin.rotation.y = Math.PI / 2;   // eixo de rolagem em X
    g.userData.spin = spin;
    g.userData.raio = raioAro + 0.03;
    return g;
  }

  function painelTFT(g, largura) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
    const ctx = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const caixaP = caixa(largura, 0.012, 0.07, 0.008, M.preto);
    const tela = new THREE.Mesh(new THREE.PlaneGeometry(largura * 0.92, 0.05), mat);
    tela.rotation.x = -Math.PI / 2;
    tela.position.y = 0.008;
    const grp = new THREE.Group(); grp.add(caixaP); grp.add(tela);
    grp.rotation.x = -0.5;   // inclina para o piloto
    g.add(grp);
    return (kmh, rpm, gear, calor) => {
      ctx.fillStyle = '#07080b'; ctx.fillRect(0, 0, 512, 192);
      const segs = 24, lit = Math.round((rpm / 12000) * segs);
      for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i < lit ? (i > segs * 0.85 ? '#ff2d2d' : i > segs * 0.7 ? '#ffb300' : '#39d353') : '#1c2128';
        ctx.fillRect(14 + i * 20, 10, 15, 20);
      }
      ctx.fillStyle = '#fff'; ctx.font = 'bold 72px Arial';
      ctx.fillText(String(kmh).padStart(3, ' '), 16, 116);
      ctx.font = 'bold 24px Arial'; ctx.fillStyle = '#8b949e';
      ctx.fillText('km/h', 196, 116);
      ctx.fillStyle = '#39d353'; ctx.font = 'bold 58px Arial';
      ctx.fillText(gear === 0 ? 'N' : String(gear), 404, 118);
      ctx.fillStyle = '#8b949e'; ctx.font = 'bold 22px Arial';
      ctx.fillText(rpm + ' rpm', 16, 156);
      if (calor > 0.05) {
        ctx.fillStyle = calor > 0.6 ? '#ff2d2d' : '#ffb300';
        ctx.fillRect(150, 140, 340 * Math.min(1, calor), 12);
      }
      tex.needsUpdate = true;
    };
  }

  const CONFIG = {
    mt09:   { nome: 'Yamaha MT-09', cil: 3, redline: 11000, torque: 88, peso: 1.0, cor: 0x2b2f36, detalhe: 0xff6a00, tipo: 'naked', raro: 0.29, larg: 0.12 },
    crf250: { nome: 'Honda CRF250F', cil: 1, redline: 9000, torque: 26, peso: 0.85, cor: 0xcc1122, detalhe: 0xffffff, tipo: 'trail', raro: 0.29, larg: 0.1 },
    cbr600: { nome: 'Honda CBR600RR', cil: 4, redline: 14000, torque: 65, peso: 1.05, cor: 0x1b4fa0, detalhe: 0xffffff, tipo: 'sport', raro: 0.3, larg: 0.12 },
    gsxr1000:{ nome: 'Suzuki GSX-R1000', cil: 4, redline: 13000, torque: 110, peso: 1.15, cor: 0x1f6fd0, detalhe: 0xffd400, tipo: 'sport', raro: 0.31, larg: 0.13 },
    africa: { nome: 'Honda Africa Twin', cil: 2, redline: 9500, torque: 112, peso: 1.1, cor: 0xd8d8d8, detalhe: 0xcc1122, tipo: 'adventure', raro: 0.34, larg: 0.13 },
    v4:     { nome: 'Ducati Panigale V4', cil: 4, redline: 14500, torque: 125, peso: 1.05, cor: 0xd0121a, detalhe: 0xffffff, tipo: 'sport', raro: 0.31, larg: 0.13 },
  };

  function construir(cfg) {
    const g = new THREE.Group();
    g.name = cfg.nome;
    const cor = new THREE.MeshPhysicalMaterial({ color: cfg.cor, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const det = new THREE.MeshStandardMaterial({ color: cfg.detalhe, roughness: 0.4, metalness: 0.3 });

    // Chassi
    [-0.09, 0.09].forEach(x => g.add(tubo([[x, 0.62, 0.4], [x, 0.56, 0.05], [x, 0.42, -0.34]], 0.022, M.metal)));
    // Motor
    const bloco = caixa(0.34, 0.28, 0.32, 0.04, M.motor); bloco.position.set(0, 0.42, 0.02); g.add(bloco);
    for (let i = 0; i < Math.min(cfg.cil, 4); i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.14, 14), M.motor);
      c.position.set(-0.12 + i * (0.24 / Math.max(1, Math.min(cfg.cil, 4) - 1 || 1)), 0.6, 0.02);
      c.rotation.x = 0.18; g.add(c);
    }
    // Tanque
    const tanque = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), cor);
    tanque.scale.set(0.2, 0.13, 0.3); tanque.position.set(0, 0.78, 0.16); tanque.castShadow = true; g.add(tanque);
    // Banco (tamanho proporcional)
    const banco = caixa(0.25, 0.07, 0.4, 0.035, M.preto);
    banco.position.set(0, 0.82, -0.22); g.add(banco);
    const rabeta = caixa(0.2, 0.1, 0.26, 0.03, cor);
    rabeta.position.set(0, 0.85, -0.48); rabeta.rotation.x = -0.12; g.add(rabeta);
    const lan = caixa(0.14, 0.025, 0.025, 0.006, M.lanterna);
    lan.position.set(0, 0.83, -0.62); g.add(lan);

    // Suspensão dianteira
    [-0.09, 0.09].forEach(x => {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.6, 12), M.metal);
      f.position.set(x, 0.56, 0.46); f.rotation.x = 0.24; f.castShadow = true; g.add(f);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 12), det);
      b.position.set(x, 0.72, 0.42); b.rotation.x = 0.24; g.add(b);
    });
    // Guidão
    g.add(tubo([[-0.34, 0.92, 0.4], [0, 0.95, 0.42], [0.34, 0.92, 0.4]], 0.012, M.metal));
    // Farol
    const farol = caixa(0.15, 0.1, 0.06, 0.025, M.preto);
    farol.position.set(0, 0.86, 0.5); g.add(farol);
    const lente = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), M.farol);
    lente.position.set(0, 0.86, 0.535); g.add(lente);
    // Escapamento
    g.add(tubo([[-0.05, 0.34, 0.22], [-0.16, 0.28, 0.05], [-0.18, 0.32, -0.25], [-0.16, 0.4, -0.5]], 0.022, M.escap));
    const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.28, 16).rotateX(Math.PI / 2), M.escap);
    muff.position.set(-0.16, 0.42, -0.58); g.add(muff);
    // Rodas
    const rf = roda(cfg.raro, cfg.larg, M.metal, 0.13);
    rf.position.set(0, 0.3, 0.72); g.add(rf);
    const rr = roda(cfg.raro, cfg.larg * 1.25, M.metal, 0.12);
    rr.position.set(0, 0.32, -0.7); g.add(rr);
    g.userData.rodas = [rf, rr];

    // Diferenciação por tipo
    if (cfg.tipo === 'sport') {
      // Carenagem frontal e bolha
      const carenagem = caixa(0.42, 0.34, 0.3, 0.06, cor);
      carenagem.position.set(0, 0.72, 0.44); g.add(carenagem);
      const bolha = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.vidro || M.preto);
      bolha.position.set(0, 0.9, 0.4); bolha.scale.set(1, 0.7, 1); g.add(bolha);
      rabeta.scale.set(0.9, 1, 1.15); rabeta.rotation.x = -0.22;
    } else if (cfg.tipo === 'trail') {
      // Suspensão mais alta, paralama alto e guidão largo
      rf.position.y = 0.34; rr.position.y = 0.36;
      const fender = caixa(0.14, 0.03, 0.3, 0.01, cor);
      fender.position.set(0, 0.66, 0.66); fender.rotation.x = 0.1; g.add(fender);
      banco.scale.set(0.95, 1.15, 1.05);
      tanque.scale.set(0.18, 0.15, 0.26);
    } else if (cfg.tipo === 'adventure') {
      // Africa Twin: bico, para-brisa alto, protetores de mão, cárter, tanque grande
      const bico = caixa(0.16, 0.06, 0.34, 0.02, cor);
      bico.position.set(0, 0.8, 0.62); bico.rotation.x = 0.12; g.add(bico);
      const parabrisa = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.34),
        new THREE.MeshPhysicalMaterial({ color: 0x334455, transparent: true, opacity: 0.5, roughness: 0.1 }));
      parabrisa.position.set(0, 1.12, 0.46); parabrisa.rotation.x = -0.25; g.add(parabrisa);
      [-0.3, 0.3].forEach(x => {
        const prot = caixa(0.05, 0.1, 0.16, 0.015, det);
        prot.position.set(x, 0.95, 0.42); g.add(prot);
      });
      const carter = caixa(0.3, 0.03, 0.34, 0.01, M.metal);
      carter.position.set(0, 0.26, 0.06); g.add(carter);
      tanque.scale.set(0.22, 0.16, 0.34);
      banco.scale.set(1, 1.2, 1.1);
      rf.position.y = 0.36; rr.position.y = 0.36;
      rabeta.scale.set(0.95, 1, 1.1);
    } else if (cfg.tipo === 'naked') {
      // Tanque maior e rabeta curta
      tanque.scale.set(0.21, 0.14, 0.32);
      rabeta.scale.set(0.85, 0.9, 0.85);
    }
    // Braço oscilante
    [-0.1, 0.1].forEach(x => g.add(tubo([[x, 0.42, -0.32], [x, 0.36, -0.55], [x, 0.33, -0.7]], 0.024, M.metal)));
    // Painel
    const atualizar = painelTFT(g, 0.18);
    // Escala/identidade por tipo
    if (cfg.tipo === 'trail') { g.scale.set(1.02, 1.1, 1.04); rf.position.z = 0.78; rr.position.z = -0.74; }
    else if (cfg.tipo === 'adventure') { g.scale.set(1.04, 1.14, 1.06); rf.position.z = 0.8; rr.position.z = -0.76; }
    else if (cfg.tipo === 'sport') { g.scale.set(1.05, 0.95, 1.08); rf.position.z = 0.76; rr.position.z = -0.72; }
    else { g.scale.set(1, 1, 1); }
    g.atualizarPainel = atualizar;
    g.atualizarPainel(0, 0, 0, 0);
    return g;
  }

  window.VYRKAL_BIKES = {
    lista: Object.keys(CONFIG),
    get: id => CONFIG[id] || CONFIG.mt09,
    construir: id => construir(CONFIG[id] || CONFIG.mt09),
  };
})();
