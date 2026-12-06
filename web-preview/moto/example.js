// Exemplo de visualização: câmera orbital, vistas, wireframe, iluminação e inspeção.
(function () {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.insertBefore(renderer.domElement, document.body.firstChild);

  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0x16191d);
  const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.05, 50);

  const hemi = new THREE.HemisphereLight(0xdde6f0, 0x202020, 0.8);
  const chave = new THREE.DirectionalLight(0xffffff, 2.6);
  chave.position.set(2, 3, 2);
  chave.castShadow = true;
  chave.shadow.mapSize.set(2048, 2048);
  Object.assign(chave.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
  chave.shadow.bias = -0.0005;
  const preench = new THREE.DirectionalLight(0x9fb8d0, 0.8);
  preench.position.set(-3, 1.5, -1);
  const contra = new THREE.DirectionalLight(0xffffff, 1.2);
  contra.position.set(-1, 2.5, -3);
  cena.add(hemi, chave, preench, contra);
  const intensidades = { hemi: 0.8, chave: 2.6, preench: 0.8, contra: 1.2 };
  let luzEstudio = true;

  const chao = new THREE.Mesh(new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.95 }));
  chao.receiveShadow = true;
  cena.add(chao);
  const grade = new THREE.GridHelper(8, 32, 0x444a52, 0x2a2e33);
  grade.position.y = 0.001;
  cena.add(grade);

  const moto = new CRF250F();
  cena.add(moto);
  const ctrl = new CRF250FController(moto);

  const alvo = new THREE.Vector3(0, 0.5, 0);
  const orb = { theta: 0.6, phi: 1.25, raio: 2.6, girar: false };
  function atualizarCamera() {
    const sp = Math.sin(orb.phi), cp = Math.cos(orb.phi);
    camera.position.set(
      alvo.x + orb.raio * sp * Math.cos(orb.theta),
      alvo.y + orb.raio * cp,
      alvo.z + orb.raio * sp * Math.sin(orb.theta));
    camera.lookAt(alvo);
  }
  const VISTAS = {
    frente:   { theta: Math.PI / 2, phi: 1.45 },
    lateral:  { theta: 0, phi: 1.45 },
    traseira: { theta: -Math.PI / 2, phi: 1.45 },
    topo:     { theta: 0.6, phi: 0.05 },
  };

  const info = document.getElementById('info');
  const ray = new THREE.Raycaster();
  let inspecao = false, destaque = null;
  function selecionar(obj) {
    const parte = ctrl.identificar(obj);
    if (destaque) { cena.remove(destaque); destaque = null; }
    if (!parte) { info.textContent = 'Nenhuma peça identificada aqui.'; return; }
    destaque = new THREE.BoxHelper(parte, 0xffcc00);
    cena.add(destaque);
    info.textContent = 'Peça: ' + parte.userData.parte;
  }

  const el = renderer.domElement;
  let arrasto = null;
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    arrasto = { x: e.clientX, y: e.clientY, mov: 0 };
  });
  el.addEventListener('pointermove', e => {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
    arrasto.x = e.clientX; arrasto.y = e.clientY;
    arrasto.mov += Math.abs(dx) + Math.abs(dy);
    orb.theta -= dx * 0.006;
    orb.phi = Math.max(0.05, Math.min(3.0, orb.phi - dy * 0.005));
  });
  el.addEventListener('pointerup', e => {
    if (arrasto && arrasto.mov < 5 && inspecao) {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = ray.intersectObject(moto, true);
      if (hits.length) selecionar(hits[0].object);
    }
    arrasto = null;
  });
  el.addEventListener('wheel', e => {
    e.preventDefault();
    orb.raio = Math.max(0.8, Math.min(8, orb.raio * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });

  document.querySelectorAll('[data-vista]').forEach(b => {
    b.onclick = () => { Object.assign(orb, VISTAS[b.dataset.vista]); };
  });
  const btn = id => document.getElementById(id);
  btn('giro').onclick = () => { orb.girar = !orb.girar; btn('giro').classList.toggle('on', orb.girar); };
  let wire = false;
  btn('wire').onclick = () => { wire = !wire; ctrl.setWireframe(wire); btn('wire').classList.toggle('on', wire); };
  btn('luz').onclick = () => {
    luzEstudio = !luzEstudio;
    hemi.intensity = luzEstudio ? intensidades.hemi : 2.2;
    chave.intensity = luzEstudio ? intensidades.chave : 0;
    preench.intensity = luzEstudio ? intensidades.preench : 0;
    contra.intensity = luzEstudio ? intensidades.contra : 0;
    btn('luz').textContent = 'Iluminação: ' + (luzEstudio ? 'estúdio' : 'plana');
  };
  btn('inspecao').onclick = () => {
    inspecao = !inspecao;
    btn('inspecao').classList.toggle('on', inspecao);
    if (!inspecao && destaque) { cena.remove(destaque); destaque = null; info.textContent = 'Modo inspeção desligado.'; }
  };
  btn('zin').onclick = () => { orb.raio = Math.max(0.8, orb.raio * 0.8); };
  btn('zout').onclick = () => { orb.raio = Math.min(8, orb.raio * 1.25); };

  btn('dir').oninput = e => ctrl.setDirecao(+e.target.value);
  btn('comp').oninput = e => ctrl.setCompressao(+e.target.value);
  btn('bal').oninput = e => ctrl.setBalanca(+e.target.value);
  btn('rol').oninput = e => ctrl.setRolagem(+e.target.value);
  btn('reset').onclick = () => {
    ctrl.resetar();
    ['dir', 'comp', 'bal', 'rol'].forEach(id => { btn(id).value = 0; });
  };

  function loop() {
    requestAnimationFrame(loop);
    if (orb.girar) orb.theta += 0.004;
    atualizarCamera();
    if (destaque) destaque.update();
    renderer.render(cena, camera);
  }
  function redimensionar() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', redimensionar);
  redimensionar();
  atualizarCamera();
  loop();
})();
