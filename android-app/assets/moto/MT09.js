// Modelo procedural Yamaha MT-09 (CP3 890cc) — naked bike.
(function () {
  const UP = new THREE.Vector3(0, 1, 0);

  const M = {
    grafite: new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.45, metalness: 0.6 }),
    preto: new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.7, metalness: 0.2 }),
    laranja: new THREE.MeshPhysicalMaterial({ color: 0xff6a00, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bfc7, roughness: 0.35, metalness: 0.9 }),
    motor: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.55, metalness: 0.7 }),
    borracha: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.95 }),
    escap: new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.4, metalness: 0.85 }),
    farol: new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0x332200, roughness: 0.2 }),
    vidro: new THREE.MeshPhysicalMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55 }),
  };

  function tubo(pontos, raio, mat) {
    const g = new THREE.Group();
    const curva = new THREE.CatmullRomCurve3(pontos.map(p => new THREE.Vector3(...p)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curva, pontos.length * 10, raio, 10, false), mat);
    m.castShadow = true; g.add(m);
    const sg = new THREE.SphereGeometry(raio * 1.15, 10, 8);
    pontos.forEach(p => { const s = new THREE.Mesh(sg, mat); s.position.set(...p); s.castShadow = true; g.add(s); });
    return g;
  }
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
  function roda(raioAro, larguraPneu, matAro, matPneu) {
    const g = new THREE.Group();
    const pneu = new THREE.Mesh(new THREE.TorusGeometry(raioAro + 0.03, larguraPneu / 2, 16, 40), matPneu);
    pneu.castShadow = true; g.add(pneu);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(raioAro, 0.014, 10, 40), matAro);
    aro.scale.z = 1.8; g.add(aro);
    // 5 raios fundidos
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const raio = new THREE.Mesh(new THREE.BoxGeometry(0.05, raioAro * 0.92, 0.03), matAro);
      raio.position.set(Math.cos(a) * raioAro * 0.46, Math.sin(a) * raioAro * 0.46, 0);
      raio.rotation.z = a - Math.PI / 2;
      g.add(raio);
    }
    g.rotation.y = Math.PI / 2;   // eixo do cubo ao longo de X (rolagem correta)
    const cubo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16).rotateX(Math.PI / 2), matAro);
    g.add(cubo);
    const disco = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.13, 40), M.metal);
    disco.position.z = -0.06; g.add(disco);
    return g;
  }

  class MT09 extends THREE.Group {
    constructor() {
      super();
      this.name = 'MT09';
      this.userData.modelo = 'Yamaha MT-09 (procedural)';
      this.partes = {};

      // Chassi (feixe de alumínio)
      const chassi = new THREE.Group(); chassi.name = 'Chassis'; chassi.userData.parte = 'Chassis';
      this.add(chassi); this.partes.Chassis = chassi;
      [-0.09, 0.09].forEach(x => {
        chassi.add(tubo([[x, 0.62, 0.42], [x, 0.58, 0.1], [x, 0.42, -0.35]], 0.022, M.metal));
      });
      chassi.add(tubo([[-0.12, 0.42, -0.35], [0.12, 0.42, -0.35]], 0.02, M.metal));

      // Motor CP3 (3 cilindros)
      const motor = new THREE.Group(); motor.name = 'Engine'; motor.userData.parte = 'Engine';
      motor.position.set(0, 0.42, 0.02); this.add(motor); this.partes.Engine = motor;
      const bloco = caixa(0.34, 0.3, 0.34, 0.04, M.motor); motor.add(bloco);
      for (let i = 0; i < 3; i++) {
        const cil = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.16, 16), M.motor);
        cil.position.set(-0.1 + i * 0.1, 0.2, 0.02); cil.rotation.x = 0.18; cil.castShadow = true; motor.add(cil);
      }
      const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 24).rotateZ(Math.PI / 2), M.preto);
      tampa.position.set(0.18, -0.02, 0); motor.add(tampa);

      // Radiador
      const rad = new THREE.Group(); rad.name = 'Radiator'; rad.userData.parte = 'Radiator';
      const rc = caixa(0.3, 0.18, 0.04, 0.01, M.preto); rc.position.set(0, 0.6, 0.3); rad.add(rc);
      this.add(rad); this.partes.Radiator = rad;

      // Tanque
      const tanque = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), M.grafite);
      tanque.scale.set(0.2, 0.13, 0.32); tanque.position.set(0, 0.78, 0.16); tanque.castShadow = true;
      this.add(tanque);

      // Banco e rabeta
      const banco = caixa(0.26, 0.09, 0.42, 0.04, M.preto);
      banco.position.set(0, 0.82, -0.22); this.add(banco);
      const rabeta = caixa(0.22, 0.12, 0.3, 0.04, M.grafite);
      rabeta.position.set(0, 0.86, -0.5); rabeta.rotation.x = -0.12; this.add(rabeta);
      const lanterna = caixa(0.16, 0.03, 0.03, 0.008, new THREE.MeshStandardMaterial({ color: 0x8a0000, emissive: 0x330000 }));
      lanterna.position.set(0, 0.84, -0.66); this.add(lanterna);

      // Suspensão dianteira USD
      const susp = new THREE.Group(); susp.name = 'FrontSuspension'; susp.userData.parte = 'FrontSuspension';
      susp.position.set(0, 0.86, 0.44); this.add(susp); this.partes.FrontSuspension = susp;
      [-0.09, 0.09].forEach(x => {
        const garfo = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.62, 14), M.metal);
        garfo.position.set(x, -0.3, 0.06); garfo.rotation.x = 0.24; garfo.castShadow = true; susp.add(garfo);
        const bota = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 14), M.laranja);
        bota.position.set(x, -0.12, 0.03); bota.rotation.x = 0.24; susp.add(bota);
      });
      const tripla = caixa(0.24, 0.04, 0.1, 0.01, M.grafite); tripla.position.set(0, 0.02, 0); susp.add(tripla);

      // Guidão largo
      const guidao = new THREE.Group(); guidao.name = 'Handlebar'; guidao.userData.parte = 'Handlebar';
      guidao.add(tubo([[-0.36, 0.06, -0.02], [-0.18, 0.08, 0], [0, 0.09, 0], [0.18, 0.08, 0], [0.36, 0.06, -0.02]], 0.012, M.metal));
      [-0.34, 0.34].forEach(x => {
        const punho = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 12).rotateZ(Math.PI / 2), M.borracha);
        punho.position.set(x, 0.06, -0.02); guidao.add(punho);
      });
      susp.add(guidao); this.partes.Handlebar = guidao;

      // Painel LCD no guidão
      const cvP = document.createElement('canvas'); cvP.width = 512; cvP.height = 192;
      const gP = cvP.getContext('2d');
      const texP = new THREE.CanvasTexture(cvP);
      const painel = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.05),
        new THREE.MeshBasicMaterial({ map: texP }));
      painel.position.set(0, 0.135, 0.03);
      painel.rotation.x = -Math.PI / 2 - 0.5; painel.rotation.z = Math.PI;
      guidao.add(painel);
      const baseP = caixa(0.19, 0.02, 0.07, 0.008, M.preto);
      baseP.position.set(0, 0.12, 0.03); guidao.add(baseP);
      this.atualizarPainel = (kmh, rpm, gear, calor) => {
        gP.fillStyle = '#08090c'; gP.fillRect(0, 0, 512, 192);
        const segs = 24, lit = Math.round((rpm / 11000) * segs);
        for (let i = 0; i < segs; i++) {
          gP.fillStyle = i < lit ? (i > segs * 0.85 ? '#ff2d2d' : (i > segs * 0.7 ? '#ffb300' : '#39d353')) : '#1c2128';
          gP.fillRect(16 + i * 20, 12, 15, 22);
        }
        gP.fillStyle = '#fff'; gP.font = 'bold 74px Arial';
        gP.fillText(String(kmh).padStart(3, ' '), 18, 118);
        gP.font = 'bold 26px Arial'; gP.fillStyle = '#8b949e';
        gP.fillText('km/h', 200, 118);
        gP.fillStyle = '#39d353'; gP.font = 'bold 60px Arial';
        gP.fillText(gear === 0 ? 'N' : String(gear), 400, 120);
        gP.fillStyle = '#8b949e'; gP.font = 'bold 24px Arial';
        gP.fillText(rpm + ' rpm', 18, 158);
        if (calor > 0.05) {
          gP.fillStyle = calor > 0.6 ? '#ff2d2d' : '#ffb300';
          gP.fillRect(150, 142, 340 * Math.min(1, calor), 14);
        }
        texP.needsUpdate = true;
      };
      this.atualizarPainel(0, 0, 0, 0);

      // Farol canhão LED central + DRLs verticais (MT-09 2021)
      const farol = new THREE.Group(); farol.name = 'Headlight'; farol.userData.parte = 'Headlight';
      const caixaFarol = caixa(0.16, 0.12, 0.08, 0.03, M.preto);
      caixaFarol.position.set(0, 0.02, 0.03); farol.add(caixaFarol);
      const canhao = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 20).rotateX(Math.PI / 2), M.farol);
      canhao.position.set(0, 0.02, 0.08); farol.add(canhao);
      [-0.062, 0.062].forEach(x => {
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), M.farol);
        drl.position.set(x, 0.02, 0.075); farol.add(drl);
      });
      susp.add(farol);

      // Entradas de ar do tanque
      [-0.08, 0.08].forEach(x => {
        const ar = caixa(0.05, 0.03, 0.02, 0.008, M.preto);
        ar.position.set(x, 0.72, 0.42); this.add(ar);
      });

      // Suporte de placa na rabeta
      const supPlaca = caixa(0.14, 0.1, 0.01, 0.006, M.preto);
      supPlaca.position.set(0, 0.78, -0.68); supPlaca.rotation.x = 0.25; this.add(supPlaca);

      // Rodas
      this.rodaFrente = roda(0.29, 0.12, M.grafite, M.borracha);
      this.rodaFrente.name = 'FrontWheel'; this.rodaFrente.userData.parte = 'FrontWheel';
      this.rodaFrente.position.set(0, -0.6, 0.12); susp.add(this.rodaFrente);
      this.partes.FrontWheel = this.rodaFrente;

      const braco = new THREE.Group(); braco.name = 'Swingarm'; braco.userData.parte = 'Swingarm';
      [-0.1, 0.1].forEach(x => braco.add(tubo([[x, 0.42, -0.34], [x, 0.36, -0.6], [x, 0.34, -0.78]], 0.026, M.grafite)));
      this.add(braco); this.partes.Swingarm = braco;

      this.rodaTraseira = roda(0.29, 0.16, M.grafite, M.borracha);
      this.rodaTraseira.name = 'RearWheel'; this.rodaTraseira.userData.parte = 'RearWheel';
      this.rodaTraseira.position.set(0, 0.34, -0.78); this.add(this.rodaTraseira);
      this.partes.RearWheel = this.rodaTraseira;

      // Amortecedor traseiro
      const amot = new THREE.Group(); amot.name = 'RearShock'; amot.userData.parte = 'RearShock';
      const corpoAmot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 14), M.laranja);
      corpoAmot.position.set(0, 0.6, -0.42); corpoAmot.rotation.x = 0.3; amot.add(corpoAmot);
      this.add(amot); this.partes.RearShock = amot;

      // Escapamento curto 4-em-1
      const escap = new THREE.Group(); escap.name = 'Exhaust'; escap.userData.parte = 'Exhaust';
      escap.add(tubo([[-0.05, 0.34, 0.24], [-0.16, 0.28, 0.1], [-0.18, 0.3, -0.2], [-0.16, 0.36, -0.44]], 0.022, M.escap));
      const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.3, 18).rotateX(Math.PI / 2), M.escap);
      muff.position.set(-0.16, 0.4, -0.56); muff.castShadow = true; escap.add(muff);
      this.add(escap); this.partes.Exhaust = escap;

      // Corrente
      const corrente = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 6, 40), M.metal);
      corrente.position.set(0.09, 0.34, -0.5); corrente.rotation.y = Math.PI / 2; corrente.scale.set(1, 1, 1.4);
      this.add(corrente);

      this.atualizar();
    }

    atualizar() {
      // pose base (sem animação de suspensão por enquanto)
    }
  }

  window.MT09 = MT09;
})();
