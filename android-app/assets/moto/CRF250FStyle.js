// Detalhes de visual da moto de referência: guidão preto, radiadores com capas,
// descanso lateral e painel LCD no topo da direção.
(function () {
  const G = window.CRF250FGeometry;
  const MF = window.CRF250FMaterials;

  window.CRF250FStyle = {
    aplicar(moto) {
      const M = MF.criar();
      const preto = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.6 });

      // Guidão preto
      if (moto.partes.Handlebar) {
        moto.partes.Handlebar.traverse(o => { if (o.isMesh) o.material = preto; });
      }

      // Radiadores pretos com capas laterais laranjas
      const rad = new THREE.Group();
      rad.name = 'Radiators';
      rad.userData.parte = 'Radiators';
      moto.add(rad);
      moto.partes.Radiators = rad;
      [-1, 1].forEach(s => {
        const nucleo = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.13), preto);
        nucleo.position.set(s * 0.115, 0.50, 0.24);
        nucleo.castShadow = true;
        rad.add(nucleo);
        const capa = new THREE.Mesh(G.caixa(0.03, 0.15, 0.14, 0.02), M.plasticoVermelho);
        capa.position.set(s * 0.135, 0.50, 0.24);
        capa.castShadow = true;
        rad.add(capa);
      });

      // Descanso lateral
      if (moto.partes.Footpegs) {
        moto.partes.Footpegs.add(G.tubo([[-0.13, 0.30, -0.05], [-0.15, 0.14, -0.14], [-0.16, 0.03, -0.22]], 0.008, M.aco));
      }

      // Painel LCD no topo da direção, virado para o piloto
      const cvL = document.createElement('canvas');
      cvL.width = 256; cvL.height = 96;
      const gL = cvL.getContext('2d');
      const tex = new THREE.CanvasTexture(cvL);
      const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.034),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      lcd.position.set(0, 0.13, 0.09);
      lcd.rotation.x = -0.5; lcd.rotation.y = Math.PI;
      if (moto.partes.FrontSuspension) moto.partes.FrontSuspension.add(lcd);

      function atualizarLCD(marcha, kmh, rpm) {
        gL.fillStyle = '#0b0f0b';
        gL.fillRect(0, 0, cvL.width, cvL.height);
        gL.fillStyle = '#b6ff3b';
        gL.font = 'bold 34px monospace';
        gL.fillText(String(kmh).padStart(3, ' ') + ' km/h', 10, 42);
        gL.font = 'bold 24px monospace';
        gL.fillText('G' + marcha + '   ' + rpm + ' rpm', 10, 82);
        tex.needsUpdate = true;
      }
      // Painel estilo Yamaha MT-09 no guidão
      const painel = new THREE.Group();
      painel.name = 'PainelMT09';
      const base = new THREE.Mesh(G.caixa(0.19, 0.055, 0.05, 0.012), preto);
      painel.add(base);
      const cvP = document.createElement('canvas');
      cvP.width = 512; cvP.height = 192;
      const gP = cvP.getContext('2d');
      const texP = new THREE.CanvasTexture(cvP);
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.048),
        new THREE.MeshBasicMaterial({ map: texP }));
      tela.position.set(0, 0.03, 0);
      tela.rotation.x = -Math.PI / 2 - 0.5; tela.rotation.z = Math.PI;
      painel.add(tela);
      painel.position.set(0, 0.17, 0.03);
      if (moto.partes.Handlebar) moto.partes.Handlebar.add(painel);

      function atualizarPainel(kmh, rpm, gear, calor) {
        // Fundo escuro
        gP.fillStyle = '#08090c'; gP.fillRect(0, 0, 512, 192);
        // Barra de RPM segmentada (estilo MT-09)
        const segs = 24, lit = Math.round((rpm / 11000) * segs);
        for (let i = 0; i < segs; i++) {
          gP.fillStyle = i < lit ? (i > segs * 0.85 ? '#ff2d2d' : (i > segs * 0.7 ? '#ffb300' : '#39d353')) : '#1c2128';
          gP.fillRect(16 + i * 20, 12, 15, 22);
        }
        // Velocidade grande
        gP.fillStyle = '#ffffff';
        gP.font = 'bold 74px Arial';
        gP.fillText(String(kmh).padStart(3, ' '), 18, 118);
        gP.font = 'bold 26px Arial';
        gP.fillStyle = '#8b949e';
        gP.fillText('km/h', 200, 118);
        // Marcha
        gP.fillStyle = '#39d353';
        gP.font = 'bold 60px Arial';
        gP.fillText(gear === 0 ? 'N' : String(gear), 400, 120);
        // RPM e temperatura
        gP.fillStyle = '#8b949e';
        gP.font = 'bold 24px Arial';
        gP.fillText(rpm + ' rpm', 18, 158);
        if (calor > 0.05) {
          gP.fillStyle = calor > 0.6 ? '#ff2d2d' : '#ffb300';
          gP.fillRect(150, 142, 340 * Math.min(1, calor), 14);
          gP.fillStyle = '#8b949e';
          gP.font = 'bold 18px Arial';
          gP.fillText('TEMP', 150, 136);
        }
        texP.needsUpdate = true;
      }
      atualizarPainel(0, 0, 0, 0);
      atualizarLCD(0, 0, 0);
      return { atualizarLCD, atualizarPainel };
    }
  };
})();
