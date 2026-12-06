// Física da moto por marcha, embreagem, reduzida, controles, câmera e integração com o som.
(function () {
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const approach = (v, t, k) => v + (t - v) * k;

  const RAIO_RODA = 0.32;
  const MASSA = 205;
  const G = 9.81;
  const REDLINE = 11000;
  const IDLE = 1300;
  const RAZAO = [0, 29.5, 20.4, 15.6, 12.6, 11.1];
  const REDUZIDA_MULT = 2.4;
  const TORQUE = 28;
  const FREIO_MOTOR = 7;
  const MU = 0.9;
  const CARGA_TRAS = 0.6;
  const CDA = 0.33;
  const CRR = 0.015;

  function curvaTorque(rpm) {
    const t = clamp(rpm / REDLINE, 0, 1.05);
    if (t < 0.6) return 0.35 + 0.65 * Math.sin((t / 0.6) * Math.PI / 2);
    return Math.max(0.5, 1 - 0.5 * ((t - 0.6) / 0.45));
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.insertBefore(renderer.domElement, document.body.firstChild);
  const cv = renderer.domElement;

  const scene = new THREE.Scene();
  const CEU = 0xa9b6c2;
  scene.background = new THREE.Color(CEU);
  scene.fog = new THREE.Fog(CEU, 25, 110);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 300);

  scene.add(new THREE.HemisphereLight(0xe3ecf4, 0x3a4530, 1.0));
  const sol = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.03;
  scene.add(sol, sol.target);

  const chaoTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 150 + Math.random() * 90;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(120, 120);
    return t;
  })();
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: 0x5b6e42, map: chaoTex, roughness: 0.97 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  scene.add(chao);

  const pose = new THREE.Group();
  scene.add(pose);
  const moto = new CRF250F();
  pose.add(moto);
  const estilo = CRF250FStyle.aplicar(moto);
  const ctrl = new CRF250FController(moto);
  moto.traverse(o => { if (o.isMesh) o.castShadow = true; });

  const entrada = {
    joyX: 0, joyY: 0, thrDrag: null,
    btn: { clutch: false, frente: false, tras: false, re: false, partida: false, pivo: false },
    teclas: {}, chuteQ: false,
  };
  const tecla = (...nomes) => nomes.some(n => entrada.teclas[n]);

  const S = {};
  let msgT = 0, msg = '';
  function setMsg(texto, segundos) { msg = texto; msgT = segundos; }

  function resetar() {
    Object.assign(S, {
      x: 0, z: 0, yaw: 0, v: 0, steer: 0, lean: 0, dist: 0,
      gear: 0, thr: 0, comp: 0, bal: 0, rpm: 0, e: 1,
      reduzida: false, frenteFreio: false, trasFreio: false, re: false, pivo: false,
      clutch: false, motor: false, kill: true, sentado: true,
      partidaT: 0, chuteT: 0, cranking: false,
    });
    msgT = 0;
    ctrl.resetar();
    atualizarBotoes();
  }

  function mudarMarcha(d) {
    const nova = clamp(S.gear + d, 0, 5);
    if (nova === S.gear) return;
    const severo = S.gear > 0 && !entrada.btn.clutch && S.motor && Math.abs(S.v) > 1;
    if (severo) {
      S.v *= 0.92;
      setMsg('Troca sem embreagem: o câmbio raspa', 2);
    }
    S.gear = nova;
    CRF250FSound.trocaMarcha(severo);
  }

  function alternarReduzida() {
    if (!entrada.btn.clutch && Math.abs(S.v) > 2 && S.gear > 0) {
      setMsg('Engate a reduzida com a moto mais lenta ou com a embreagem puxada', 2.5);
      return;
    }
    S.reduzida = !S.reduzida;
    CRF250FSound.trocaMarcha(false);
    atualizarBotoes();
  }

  function passo(dt) {
    const embreagemBtn = entrada.btn.clutch || tecla('c');
    const frente = entrada.btn.frente || tecla(' ');
    const tras = entrada.btn.tras || tecla('s', 'arrowdown');
    const re = entrada.btn.re || tecla('r');
    const partida = entrada.btn.partida || tecla('i');
    const pivo = entrada.btn.pivo || tecla('p');
    const joyX = clamp(entrada.joyX + (tecla('a', 'arrowleft') ? -1 : 0) + (tecla('d', 'arrowright') ? 1 : 0), -1, 1);
    S.frenteFreio = frente; S.trasFreio = tras; S.re = re; S.pivo = pivo;

    S.clutch = embreagemBtn;
    S.e = embreagemBtn ? Math.max(0, S.e - dt * 12) : Math.min(1, S.e + dt * 2.9);

    if (S.kill && S.motor) S.motor = false;
    S.cranking = partida && embreagemBtn && !S.kill && !S.motor;
    if (S.cranking) {
      S.partidaT += dt;
      if (S.partidaT > 0.7) {
        S.motor = true; S.rpm = IDLE; S.partidaT = 0;
        CRF250FSound.estouro(1.0);
      }
    } else S.partidaT = 0;

    if (entrada.chuteQ) {
      entrada.chuteQ = false;
      if (S.kill) setMsg('Ignição desligada', 1.5);
      else if (!embreagemBtn) setMsg('Segure a embreagem para dar chute', 2);
      else if (!S.motor) S.chuteT = 0.35;
    }
    if (S.chuteT > 0) {
      S.chuteT -= dt;
      if (S.chuteT <= 0) {
        if (!S.kill && embreagemBtn && !S.motor && Math.random() < 0.6) {
          S.motor = true; S.rpm = IDLE; CRF250FSound.estouro(1.0);
        } else setMsg('Chute falhou, tente de novo', 2);
      }
    }

    if (entrada.thrDrag !== null) S.thr = entrada.thrDrag;
    else if (tecla('w', 'arrowup')) S.thr = 1;
    else S.thr = Math.max(0, S.thr - dt * 2.5);

    const ratio = S.gear > 0 ? RAZAO[S.gear] * (S.reduzida ? REDUZIDA_MULT : 1) : 0;
    const velRoda = Math.abs(S.v) / (2 * Math.PI * RAIO_RODA) * 60;
    const rpmAcoplado = velRoda * ratio;

    if (!S.motor) {
      S.rpm = approach(S.rpm, S.cranking ? 650 : 0, dt * 3);
    } else {
      const livre = IDLE + S.thr * (REDLINE * 1.03 - IDLE);
      const rpmLivre = S.rpm + (livre - S.rpm) * Math.min(1, dt * (S.thr > 0.05 ? 5 : 2.5));
      let novo = rpmLivre;
      if (S.gear > 0 && S.e > 0.02) {
        const acoplado = Math.max(rpmAcoplado, IDLE * 0.7);
        novo = rpmLivre * (1 - S.e) + acoplado * S.e;
      }
      if (S.gear > 0 && S.e > 0.9 && rpmAcoplado < 700 && S.thr < 0.25 && Math.abs(S.v) < 1.5) {
        S.motor = false; S.rpm = 0;
        setMsg('Motor morreu', 2.5);
        CRF250FSound.estouro(0.5);
      } else {
        S.rpm = clamp(novo, 0, REDLINE * 1.05);
      }
    }

    const limitador = S.rpm >= REDLINE;
    const gasEfetivo = limitador ? 0 : S.thr;
    const torqueRoda = curvaTorque(S.rpm) * TORQUE;
    let fMotor = 0;
    if (S.gear > 0 && S.motor) {
      const freio = (1 - S.thr) * FREIO_MOTOR * (S.rpm / REDLINE);
      fMotor = S.e * (torqueRoda * gasEfetivo - freio) * ratio / RAIO_RODA;
    }
    const fMax = MU * MASSA * G * CARGA_TRAS;
    fMotor = clamp(fMotor, -fMax, fMax);

    const sinal = Math.sign(S.v);
    const fArrasto = 0.5 * 1.2 * CDA * S.v * Math.abs(S.v);
    const fRolamento = Math.abs(S.v) > 0.05 ? CRR * MASSA * G * sinal : 0;
    let a = (fMotor - fArrasto - fRolamento) / MASSA;

    if (S.frenteFreio && Math.abs(S.v) > 0.05) a -= sinal * 7;
    if (S.trasFreio && Math.abs(S.v) > 0.05) a -= sinal * 3.5;

    const podeRe = S.re && (!S.motor || S.gear === 0);
    if (podeRe && S.v <= 0.3) {
      S.v = approach(S.v, -1.2, dt * 2);
    } else {
      S.v += a * dt;
      if (sinal !== 0 && Math.sign(S.v) !== sinal && (S.frenteFreio || S.trasFreio)) S.v = 0;
    }
    if (Math.abs(S.v) < 0.02 && !podeRe && fMotor === 0) S.v = 0;

    S.steer = approach(S.steer, joyX * 0.5, Math.min(1, dt * 8));
    let taxaGiro = S.v * Math.tan(S.steer) / 1.42;
    if (S.pivo && Math.abs(S.v) < 1.5) {
      taxaGiro += S.steer * 1.6;
      S.v *= (1 - dt * 0.5);
    }
    S.yaw += taxaGiro * dt;
    S.x += Math.sin(S.yaw) * S.v * dt;
    S.z += Math.cos(S.yaw) * S.v * dt;
    S.dist += S.v * dt;

    const alvoLean = clamp(-S.steer * Math.min(1, Math.abs(S.v) / 8) * 0.4, -0.45, 0.45);
    S.lean = approach(S.lean, alvoLean, Math.min(1, dt * 5));
    const alvoComp = (S.frenteFreio && S.v > 0.5 ? 0.12 : 0) + Math.max(0, entrada.joyY) * 0.06;
    S.comp = approach(S.comp, clamp(alvoComp, 0, 0.285), Math.min(1, dt * 6));
    const alvoBal = S.thr * 0.05 - (S.trasFreio && S.v > 0.5 ? 0.06 : 0);
    S.bal = approach(S.bal, alvoBal, Math.min(1, dt * 6));

    pose.position.set(S.x, 0, S.z);
    pose.rotation.y = S.yaw;
    moto.rotation.z = S.lean;
    ctrl.setDirecao(S.steer);
    ctrl.setCompressao(S.comp);
    ctrl.setBalanca(S.bal);
    ctrl.setRolagem(S.dist);

    CRF250FSound.atualizar({
      rpm: S.rpm, redline: REDLINE, thr: S.thr, motor: S.motor,
      cranking: S.cranking, gear: S.gear, e: S.e, v: S.v,
    }, dt);

    if (msgT > 0) msgT -= dt;
  }

  function textoStatus() {
    if (msgT > 0) return msg;
    if (S.kill) return 'Ignição desligada: toque em DESLIGADO para ligar';
    if (!S.motor) return S.clutch ? 'Parado: segure o botão de partida' : 'Parado: Segure a embreagem e segure o botão de partida';
    if (S.gear === 0) return 'Motor ligado em ponto morto: use ▲ para engatar a 1ª';
    if (S.clutch) return 'Embreagem puxada: solte devagar para andar';
    return 'Andando na ' + S.gear + 'ª marcha' + (S.reduzida ? ' (reduzida)' : '');
  }
  function atualizarBotoes() {
    $('ignTxt').textContent = S.kill ? 'Desligado' : 'Ligado';
    $('ign').classList.toggle('ativo', !S.kill);
    $('sentar').textContent = S.sentado ? 'Sentar' : 'Em pé';
    $('reduzida').classList.toggle('ativo', S.reduzida);
    $('reduzida').querySelector('small').textContent = S.reduzida ? 'ligada' : 'desligada';
  }
  let quadro = 0;
  function atualizarHUD() {
    const kmh = Math.round(Math.abs(S.v) * 3.6);
    const rpm = Math.round(S.rpm);
    $('hud').textContent = 'Marcha ' + S.gear + (S.reduzida ? ' R' : '') + ' · ' + kmh + ' km/h · ' + rpm + ' rpm';
    $('thrFill').style.height = (S.thr * 100) + '%';
    $('status').textContent = textoStatus();
    estilo.atualizarLCD(S.gear, kmh, rpm);
  }

  const MODOS = ['Câmera: 3ª pessoa', 'Câmera: 1ª pessoa', 'Câmera: órbita'];
  let modoCam = 0;
  const orb = { theta: Math.PI, phi: 1.2, raio: 5 };
  function atualizarCamera() {
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    if (modoCam === 0) {
      const alt = S.sentado ? 1.2 : 1.9;
      camera.position.set(S.x - fx * 4.6, alt + 0.6, S.z - fz * 4.6);
      camera.lookAt(S.x + fx * 2, 1.0, S.z + fz * 2);
    } else if (modoCam === 1) {
      const alt = S.sentado ? 1.25 : 1.65;
      camera.position.set(S.x + fx * 0.2, alt, S.z + fz * 0.2);
      camera.lookAt(S.x + fx * 30, alt - 0.3, S.z + fz * 30);
    } else {
      const sp = Math.sin(orb.phi), cp = Math.cos(orb.phi);
      camera.position.set(S.x + orb.raio * sp * Math.cos(orb.theta), 0.8 + orb.raio * cp,
        S.z + orb.raio * sp * Math.sin(orb.theta));
      camera.lookAt(S.x, 0.8, S.z);
    }
  }

  function segurar(id, aoApertar, aoSoltar) {
    const el = $(id);
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('on');
      aoApertar();
    });
    const soltar = () => { el.classList.remove('on'); aoSoltar(); };
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
    el.addEventListener('lostpointercapture', soltar);
  }
  function apertar(id, fn) {
    $(id).addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
  }

  segurar('embreagem', () => entrada.btn.clutch = true, () => entrada.btn.clutch = false);
  segurar('remo', () => entrada.btn.re = true, () => entrada.btn.re = false);
  segurar('frente', () => entrada.btn.frente = true, () => entrada.btn.frente = false);
  segurar('traseiro', () => entrada.btn.tras = true, () => entrada.btn.tras = false);
  segurar('iniciar', () => entrada.btn.partida = true, () => entrada.btn.partida = false);
  segurar('pivo', () => entrada.btn.pivo = true, () => entrada.btn.pivo = false);

  apertar('chute', () => entrada.chuteQ = true);
  apertar('cima', () => mudarMarcha(1));
  apertar('baixo', () => mudarMarcha(-1));
  apertar('sentar', () => { S.sentado = !S.sentado; atualizarBotoes(); });
  apertar('ign', () => {
    S.kill = !S.kill;
    if (S.kill) S.motor = false;
    atualizarBotoes();
  });
  apertar('reiniciar', resetar);
  apertar('reduzida', alternarReduzida);
  apertar('camera', () => {
    modoCam = (modoCam + 1) % MODOS.length;
    $('camera').textContent = MODOS[modoCam];
  });
  apertar('som', () => {
    CRF250FSound.iniciar();
    CRF250FSound.setLigado(!CRF250FSound.ligado);
    $('som').textContent = 'Som: ' + (CRF250FSound.ligado ? 'ligado' : 'desligado');
  });
  apertar('menu', () => setMsg('Menu ainda não implementado', 2));

  const thrEl = $('thr');
  function thrDaTela(y) {
    const r = thrEl.getBoundingClientRect();
    return clamp(1 - (y - r.top) / r.height, 0, 1);
  }
  thrEl.addEventListener('pointerdown', e => {
    e.preventDefault(); thrEl.setPointerCapture(e.pointerId);
    entrada.thrDrag = thrDaTela(e.clientY);
  });
  thrEl.addEventListener('pointermove', e => {
    if (entrada.thrDrag !== null) entrada.thrDrag = thrDaTela(e.clientY);
  });
  const thrSolta = () => { entrada.thrDrag = null; };
  thrEl.addEventListener('pointerup', thrSolta);
  thrEl.addEventListener('pointercancel', thrSolta);
  thrEl.addEventListener('lostpointercapture', thrSolta);

  const joyEl = $('joy'), knob = $('knob'), RAIO_JOY = 70;
  function joyPos(e) {
    const r = joyEl.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / RAIO_JOY);
    const ux = dx / d * k, uy = dy / d * k;
    entrada.joyX = ux;
    entrada.joyY = -uy;
    knob.style.transform = `translate(${ux * RAIO_JOY}px, ${uy * RAIO_JOY}px)`;
  }
  joyEl.addEventListener('pointerdown', e => {
    e.preventDefault(); joyEl.setPointerCapture(e.pointerId); joyPos(e);
  });
  joyEl.addEventListener('pointermove', e => {
    if (joyEl.hasPointerCapture(e.pointerId)) joyPos(e);
  });
  const joyZera = () => {
    entrada.joyX = 0; entrada.joyY = 0;
    knob.style.transform = 'translate(0px, 0px)';
  };
  joyEl.addEventListener('pointerup', joyZera);
  joyEl.addEventListener('pointercancel', joyZera);
  joyEl.addEventListener('lostpointercapture', joyZera);

  let arrasto = null;
  cv.addEventListener('pointerdown', e => {
    if (modoCam !== 2) return;
    arrasto = { x: e.clientX, y: e.clientY };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
    arrasto.x = e.clientX; arrasto.y = e.clientY;
    orb.theta -= dx * 0.005;
    orb.phi = clamp(orb.phi - dy * 0.004, 0.1, 1.5);
  });
  cv.addEventListener('pointerup', () => { arrasto = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    orb.raio = clamp(orb.raio * Math.exp(e.deltaY * 0.001), 2, 25);
  }, { passive: false });

  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    entrada.teclas[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    if (k === 'e') mudarMarcha(1);
    if (k === 'q') mudarMarcha(-1);
    if (k === 'k') entrada.chuteQ = true;
    if (k === 'g') alternarReduzida();
    if (k === 'm') $('som').click();
  });
  window.addEventListener('keyup', e => { entrada.teclas[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { entrada.teclas = {}; });

  const ativarSom = () => CRF250FSound.iniciar();
  window.addEventListener('pointerdown', ativarSom, { once: true });
  window.addEventListener('keydown', ativarSom, { once: true });

  let ultimo = performance.now();
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min((t - ultimo) / 1000, 0.05);
    ultimo = t;
    passo(dt);
    sol.position.set(S.x + 8, 14, S.z + 6);
    sol.target.position.set(S.x, 0, S.z);
    atualizarCamera();
    renderer.render(scene, camera);
    if (quadro++ % 6 === 0) atualizarHUD();
  }

  function redimensionar() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', redimensionar);

  redimensionar();
  resetar();
  requestAnimationFrame(frame);
})();
