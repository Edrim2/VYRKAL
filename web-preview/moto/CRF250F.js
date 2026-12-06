// Classe principal da moto. Cada componente é um grupo nomeado (userData.parte).
(function () {
  const C = window.CRF250FConfig;
  const G = window.CRF250FGeometry;
  const MF = window.CRF250FMaterials;
  const UP = new THREE.Vector3(0, 1, 0);

  const espelhar = pts => pts.map(p => [-p[0], p[1], p[2]]);
  function lado(grupo, pts, raio, mat) {
    grupo.add(G.tubo(pts, raio, mat));
    grupo.add(G.tubo(espelhar(pts), raio, mat));
  }
  function circulo(n, raio, z, e) {
    const itens = [];
    for (let k = 0; k < n; k++) {
      const a = k * Math.PI * 2 / n;
      itens.push({ p: [Math.cos(a) * raio, Math.sin(a) * raio, z], e });
    }
    return itens;
  }
  function orientar(m, A, B) {
    const d = B.clone().sub(A), L = d.length();
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    m.scale.set(1, L, 1);
  }

  class CRF250F extends THREE.Group {
    constructor() {
      super();
      this.name = 'CRF250F';
      this.userData.modelo = 'Honda CRF 250F (procedural)';
      this.partes = {};
      const M = MF.criar();
      this.eixoDirecao = new THREE.Vector3(...C.eixoDianteiro).sub(new THREE.Vector3(...C.direcao.topo));
      this.comprimentoGarfo = this.eixoDirecao.length();
      this.eixoDirecao.normalize();

      this._chassi(M);
      this._subchassi(M);
      this._motor(M);
      this._tanque(M);
      this._carenagem(M);
      this._assento(M);
      this._suspensaoDianteira(M);
      this._suspensaoTraseira(M);
      this._transmissao(M);
      this._escapamento(M);
      this._pedaleiras(M);
      this._iluminacao(M);
      this.atualizar();
    }

    _grupo(nome, pai = this) {
      const g = new THREE.Group();
      g.name = nome;
      g.userData.parte = nome;
      pai.add(g);
      this.partes[nome] = g;
      return g;
    }

    _chassi(M) {
      const g = this._grupo('Chassis'), r = C.quadroRaio, mq = M.quadro;
      g.add(G.tubo([[0, 0.84, 0.40], [0, 0.95, 0.46]], r * 1.25, mq));
      lado(g, [[0.05, 0.90, 0.42], [0.06, 0.88, 0.10], [0.07, 0.80, -0.25]], r, mq);
      lado(g, [[0.06, 0.82, 0.40], [0.07, 0.58, 0.22], [0.07, 0.36, 0.10]], r, mq);
      lado(g, [[0.07, 0.36, 0.10], [0.06, 0.30, -0.05], [0.06, 0.36, -0.30]], r, mq);
      g.add(G.tubo([[-0.10, 0.28, 0.10], [0, 0.27, 0.08], [0.10, 0.28, 0.10]], r, mq));
      g.add(G.tubo([[-0.13, 0.36, -0.30], [0.13, 0.36, -0.30]], r * 1.1, mq));
    }

    _subchassi(M) {
      const g = this._grupo('Subframe'), r = C.quadroRaio * 0.9, mq = M.quadro;
      lado(g, [[0.07, 0.80, -0.25], [0.07, 0.84, -0.45], [0.07, 0.80, -0.58]], r, mq);
      g.add(G.tubo([[-0.07, 0.84, -0.58], [0, 0.85, -0.60], [0.07, 0.84, -0.58]], r, mq));
    }

    _motor(M) {
      const g = this._grupo('Engine'), [mx, my, mz] = C.motor;
      const carter = new THREE.Mesh(G.caixa(0.20, 0.18, 0.16, 0.03), M.metalPintado);
      carter.position.set(mx, my, mz);
      carter.castShadow = true;
      g.add(carter);

      const barril = new THREE.Group();
      barril.position.set(mx, my + 0.11, mz + 0.03);
      barril.rotation.x = 0.26;
      barril.add(G.cilindroAletado(0.05, 0.12, 9, M.metalPintado, M.metalPintado));
      const cabeca = new THREE.Mesh(G.caixa(0.11, 0.09, 0.11, 0.02), M.metalPintado);
      cabeca.position.y = 0.105;
      barril.add(cabeca);
      const tampaValvulas = new THREE.Mesh(G.caixa(0.10, 0.02, 0.09, 0.008), M.plasticoPreto);
      tampaValvulas.position.y = 0.155;
      barril.add(tampaValvulas);
      g.add(barril);

      [-0.11, 0.11].forEach(dx => {
        const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 32).rotateZ(Math.PI / 2), M.plasticoPreto);
        tampa.position.set(mx + dx, my - 0.01, mz);
        tampa.castShadow = true;
        g.add(tampa);
      });

      const parafusos = [];
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        parafusos.push({ p: [mx - 0.124, my - 0.01 + Math.sin(a) * 0.045, mz + Math.cos(a) * 0.045], e: [0, 0, Math.PI / 2] });
        parafusos.push({ p: [mx + 0.124, my - 0.01 + Math.sin(a) * 0.045, mz + Math.cos(a) * 0.045], e: [0, 0, Math.PI / 2] });
      }
      g.add(G.parafusos(parafusos, M.aco));

      g.add(G.tubo([[mx + 0.12, my - 0.07, mz], [mx + 0.16, my - 0.09, mz + 0.01], [mx + 0.20, my - 0.09, mz + 0.04]], 0.0055, M.aco));
      g.add(G.tubo([[mx - 0.12, my - 0.08, mz - 0.02], [mx - 0.16, my - 0.11, mz - 0.04], [mx - 0.17, my - 0.13, mz - 0.12]], 0.0055, M.aco));
      const tampaInsp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 16).rotateX(Math.PI / 2), M.aco);
      tampaInsp.position.set(mx, my + 0.03, mz + 0.082);
      g.add(tampaInsp);
    }

    _tanque(M) {
      const g = this._grupo('FuelTank');
      const t = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), M.plasticoVermelho);
      t.scale.set(0.19, 0.11, 0.34);
      t.position.set(...C.tanque);
      t.castShadow = true;
      g.add(t);
      const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 20), M.aco);
      tampa.position.set(C.tanque[0], C.tanque[1] + 0.105, C.tanque[2] - 0.04);
      g.add(tampa);
    }

    _carenagem(M) {
      const g = this._grupo('Bodywork');
      [-0.104, 0.104].forEach(x => {
        const lateral = new THREE.Mesh(G.caixa(0.025, 0.16, 0.36, 0.04), M.plasticoVermelho);
        lateral.position.set(x, 0.84, 0.10);
        lateral.castShadow = true;
        g.add(lateral);
      });
      const protetor = new THREE.Mesh(G.caixa(0.22, 0.08, 0.20, 0.03), M.plasticoPreto);
      protetor.position.set(0, 0.22, 0.12);
      g.add(protetor);

      const trasEixo = new THREE.Group();
      trasEixo.position.set(...C.eixoTraseiro);
      trasEixo.rotation.y = Math.PI / 2;
      trasEixo.add(new THREE.Mesh(G.faixaArco(0.345, 0.37, Math.PI * 0.2, Math.PI * 0.8, 0.12), M.plasticoVermelho));
      g.add(trasEixo);
    }

    _assento(M) {
      const g = this._grupo('Seat');
      const base = new THREE.Mesh(G.caixa(0.26, 0.50, 0.07, 0.05), M.bancoTexturizado);
      base.rotation.x = -Math.PI / 2;
      base.position.set(0, C.alturaSelim - 0.035, -0.25);
      base.castShadow = true;
      g.add(base);
    }

    _roda(pai, pos, cfg, M, op) {
      const raioAro = cfg.aro * 0.0254 / 2, raioExt = raioAro + cfg.altura;
      const holder = new THREE.Group();
      holder.name = op.nome;
      holder.userData.parte = op.nome;
      holder.position.set(...pos);
      holder.rotation.y = Math.PI / 2;
      pai.add(holder);
      this.partes[op.nome] = holder;

      const spinner = new THREE.Group();
      spinner.name = op.nome + 'Spinner';
      holder.add(spinner);
      spinner.add(G.pneu(raioExt, cfg.largura, { borracha: M.borrachaTexturizada, cravo: M.borrachaTexturizada }));
      spinner.add(G.aro(raioAro, M.aroAnodizado));
      spinner.add(G.raios(raioAro, 0.045, cfg.raios, M.aco));
      spinner.add(G.cubo(M.aco));

      if (op.paralama) {
        holder.add(new THREE.Mesh(G.faixaArco(0.365, 0.39, Math.PI * 0.2, Math.PI * 0.8, 0.12), M.plasticoVermelho));
      }
      if (op.freio) {
        const disco = new THREE.Group();
        disco.name = 'BrakeDisc';
        disco.userData.parte = 'Brakes';
        disco.add(G.disco(0.10, 0.13, M.discoFreio, -0.045));
        disco.add(G.parafusos(circulo(6, 0.075, -0.049, [Math.PI / 2, 0, 0]), M.aco));
        spinner.add(disco);

        const pinca = new THREE.Group();
        pinca.name = 'Caliper';
        pinca.userData.parte = 'Brakes';
        const corpoPinca = new THREE.Mesh(G.caixa(0.035, 0.065, 0.05, 0.008), M.aco);
        corpoPinca.position.set(0.09, 0.062, -0.075);
        pinca.add(corpoPinca);
        holder.add(pinca);
      }
      if (op.pinhao) {
        const raioCoroa = cfg.coroa * C.corrente.passo / (2 * Math.PI);
        const coroa = G.coroa(cfg.coroa, raioCoroa, M.acoDupla);
        coroa.name = 'RearSprocket';
        coroa.position.z = 0.085;
        spinner.add(coroa);
      }
      return { holder, spinner };
    }

    _suspensaoDianteira(M) {
      const piv = this._grupo('FrontSuspension');
      piv.position.set(...C.direcao.topo);
      this.direcaoPivo = piv;

      const e = this.eixoDirecao, L = this.comprimentoGarfo, D = C.direcao, meia = D.garfoEntreeixo / 2;
      const garfoFixo = this._grupo('ForkStanchions', piv);
      const deslizantes = this._grupo('ForkSliders', piv);
      deslizantes.position.copy(e).multiplyScalar(L);
      for (const x of [-meia, meia]) {
        garfoFixo.add(G.tubo([[x, e.y * 0.02, e.z * 0.02], [x, e.y * (L - 0.30), e.z * (L - 0.30)]], D.tuboInterno, M.cromo));
        deslizantes.add(G.tubo([[x, e.y * -0.30, e.z * -0.30], [x, 0, 0]], D.tuboExterno, M.metalPintado));
      }

      const tripla = new THREE.Mesh(G.caixa(0.22, 0.03, 0.10, 0.01), M.metalPintado);
      tripla.position.set(0, 0.02, 0);
      piv.add(tripla);
      const triplaInf = new THREE.Mesh(G.caixa(0.22, 0.03, 0.10, 0.01), M.metalPintado);
      triplaInf.position.set(e.x * 0.12, e.y * 0.12, e.z * 0.12);
      piv.add(triplaInf);
      piv.add(G.cilindroEntre([e.x * -0.06, e.y * -0.06, e.z * -0.06], [e.x * 0.06, e.y * 0.06, e.z * 0.06], 0.024, M.aco));

      const guidao = this._grupo('Handlebar', piv);
      guidao.add(G.tubo([[-0.38, 0.18, -0.03], [-0.2, 0.20, -0.01], [0, 0.21, 0], [0.2, 0.20, -0.01], [0.38, 0.18, -0.03]], 0.011, M.aluminioEscovado));
      guidao.add(G.tubo([[0, 0, 0], [0, 0.21, 0]], 0.014, M.aluminioEscovado));

      const controles = this._grupo('Controls', piv);
      [-0.36, 0.36].forEach(x => {
        const punho = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.13, 14).rotateZ(Math.PI / 2), M.plasticoPreto);
        punho.position.set(x, 0.18, -0.03);
        controles.add(punho);
      });
      controles.add(G.tubo([[0.34, 0.20, 0], [0.25, 0.205, 0.06]], 0.0045, M.aco));
      controles.add(G.tubo([[-0.34, 0.20, 0], [-0.27, 0.20, 0.07]], 0.0045, M.aco));

      const placa = new THREE.Mesh(G.caixa(0.24, 0.16, 0.012, 0.03), M.plasticoVermelho);
      placa.position.set(0, 0.08, 0.13);
      placa.rotation.x = -0.25;
      placa.name = 'NumberPlate';
      piv.add(placa);

      this.rodaFrente = this._roda(deslizantes, [0, 0, 0], C.roda.dianteira, M, { nome: 'FrontWheel', freio: true, paralama: true });
    }

    _suspensaoTraseira(M) {
      const sw = this._grupo('RearSuspension');
      sw.position.set(...C.pivoOscilante);
      this.balanca = sw;
      const eixo = [0, C.eixoTraseiro[1] - C.pivoOscilante[1], C.eixoTraseiro[2] - C.pivoOscilante[2]];

      lado(sw, [[0.10, 0, 0], [0.08, eixo[1] + 0.02, eixo[2] + 0.12], [0.06, eixo[1], eixo[2]]], 0.011, M.quadro);
      sw.add(G.cilindroEntre([-0.07, eixo[1], eixo[2]], [0.07, eixo[1], eixo[2]], 0.009, M.aco));

      this.rodaTraseira = this._roda(sw, eixo, C.roda.traseira, M, { nome: 'RearWheel', freio: true, pinhao: true });

      this.amortecedor = {
        corpo: new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 16), M.aluminioEscovado),
        haste: new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 12), M.cromo),
        mola: G.mola(0.024, 1, 8, 0.0035, M.aco),
      };
      Object.values(this.amortecedor).forEach(m => { m.castShadow = true; this.add(m); });
    }

    _transmissao(M) {
      const g = this._grupo('Drivetrain');
      const cc = C.corrente;
      const rPinhao = cc.pinhaoDentes * cc.passo / (2 * Math.PI);
      const rCoroa = C.roda.traseira.coroa * cc.passo / (2 * Math.PI);
      this.rPinhao = rPinhao;
      this.rCoroa = rCoroa;

      const pinhao = G.coroa(cc.pinhaoDentes, rPinhao, M.acoDupla);
      pinhao.name = 'FrontSprocket';
      pinhao.position.set(cc.x, cc.pinhaoY, cc.pinhaoZ);
      pinhao.rotation.y = Math.PI / 2;
      g.add(pinhao);

      const caminho = G.caminhoCorrente([cc.pinhaoY, cc.pinhaoZ], rPinhao, [C.eixoTraseiro[1], C.eixoTraseiro[2]], rCoroa);
      this.corrente = G.corrente(caminho, cc.x, cc.passo, M.aco);
      g.add(this.corrente);

      const guia = new THREE.Mesh(G.caixa(0.012, 0.05, 0.12, 0.004), M.plasticoPreto);
      guia.name = 'ChainGuide';
      guia.position.set(cc.x, 0.23, -0.42);
      g.add(guia);
    }

    _escapamento(M) {
      const g = this._grupo('Exhaust');
      g.add(G.tubo([[-0.05, 0.38, 0.12], [-0.11, 0.32, 0.22], [-0.12, 0.30, 0.05], [-0.12, 0.42, -0.22], [-0.12, 0.72, -0.24]], 0.017, M.escapamento));
      const perfil = [[0, -0.16], [0.035, -0.14], [0.045, -0.08], [0.045, 0.08], [0.03, 0.15], [0, 0.16]]
        .map(p => new THREE.Vector2(p[0], p[1]));
      const silencioso = new THREE.Mesh(new THREE.LatheGeometry(perfil, 28).rotateX(Math.PI / 2), M.escapamento);
      silencioso.position.set(-0.12, 0.74, -0.40);
      silencioso.castShadow = true;
      g.add(silencioso);
    }

    _pedaleiras(M) {
      const g = this._grupo('Footpegs');
      [-0.19, 0.19].forEach(x => {
        const pedal = new THREE.Mesh(G.caixa(0.11, 0.02, 0.045, 0.005), M.plasticoPreto);
        pedal.position.set(x, 0.26, -0.10);
        pedal.castShadow = true;
        g.add(pedal);
      });
      lado(g, [[0.07, 0.30, -0.02], [0.17, 0.27, -0.09]], 0.008, M.aco);
    }

    _iluminacao(M) {
      const g = this._grupo('Lighting');
      const lanterna = new THREE.Mesh(G.caixa(0.05, 0.015, 0.02, 0.004), M.lanternaVermelha);
      lanterna.name = 'TailLight';
      lanterna.position.set(0, 0.66, -0.80);
      g.add(lanterna);
      if (C.temFarol) {
        const farol = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), M.lanternaVermelha);
        farol.position.set(0, 0.99, 0.62);
        g.add(farol);
      }
    }

    atualizar() {
      this.balanca.updateMatrix();
      const U = new THREE.Vector3(...C.pontoAmortecedorSuperior);
      const Lr = new THREE.Vector3(...C.pontoAmortecedorInferior).applyMatrix4(this.balanca.matrix);
      const A = this.amortecedor;
      const meio = U.clone().lerp(Lr, 0.55);
      orientar(A.corpo, U, meio);
      orientar(A.haste, meio, Lr);
      const dir = Lr.clone().sub(U), len = dir.length(), dn = dir.clone().normalize();
      A.mola.position.copy(U).addScaledVector(dn, len * 0.15);
      A.mola.quaternion.setFromUnitVectors(UP, dn);
      A.mola.scale.set(1, len * 0.4, 1);
    }
  }

  window.CRF250F = CRF250F;
})();
