// VYRKAL · piloto procedural para a CRF250F.
// Peças low-poly com materiais PBR, braços que seguem o guidão e sujeira.
(function () {
  const UP = new THREE.Vector3(0, 1, 0);
  const MUD = new THREE.Color('#5b3a22');

  function mat(color, rough, metal) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: rough == null ? 0.68 : rough,
      metalness: metal == null ? 0 : metal
    });
  }

  function segment(radius, material, materialEnd) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.92, radius, 1, 9),
      material
    );
    mesh.castShadow = true;
    if (materialEnd) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(radius, 9, 7), materialEnd);
      cap.castShadow = true;
      mesh.add(cap);
    }
    return mesh;
  }

  function placeSegment(mesh, a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length() || 0.001;
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, d.normalize());
    mesh.scale.set(1, len, 1);
  }

  function numberTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#e9e5d8';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#1b1e22';
    g.lineWidth = 7;
    g.strokeRect(5, 5, 118, 118);
    g.fillStyle = '#1b1e22';
    g.font = 'bold 92px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('7', 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  class Rider extends THREE.Group {
    constructor(bike) {
      super();
      this.name = 'Rider';
      this.bike = bike;
      this.materials = [];
      this._build();
      bike.add(this);
    }

    _track(material) {
      const entry = { mat: material, base: material.color.clone() };
      this.materials.push(entry);
      return material;
    }

    _build() {
      const jersey = this._track(mat(0x243241, 0.72));
      const jerseyLight = this._track(mat(0xe7e1d3, 0.74));
      const accent = this._track(mat(0xff6b00, 0.58));
      const pants = this._track(mat(0x1b2026, 0.8));
      const rubber = this._track(mat(0x121417, 0.9));
      const boot = this._track(mat(0xd9d3c5, 0.66));
      const helmet = this._track(mat(0xe9e5d8, 0.38));
      const visor = this._track(mat(0x101820, 0.22, 0.15));
      const metal = this._track(mat(0x8d949c, 0.35, 0.7));

      // Pelve / quadril preso ao banco.
      const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), pants);
      pelvis.scale.set(0.18, 0.11, 0.15);
      pelvis.position.set(0, 0.985, -0.22);
      pelvis.castShadow = true;
      this.add(pelvis);

      // Tronco articulado (inclina em aceleração/frenagem).
      this.torso = new THREE.Group();
      this.torso.position.set(0, 0.985, -0.22);
      this.torso.rotation.x = -0.34;
      this.add(this.torso);

      const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.30, 5, 12), jersey);
      chest.scale.set(1.02, 1, 0.74);
      chest.position.set(0, 0.30, 0.055);
      chest.castShadow = true;
      this.torso.add(chest);

      // Peitoral e faixa da equipe.
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.30, 0.075), jerseyLight);
      plate.position.set(0, 0.31, 0.185);
      plate.rotation.x = 0.04;
      plate.castShadow = true;
      this.torso.add(plate);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.29, 0.012), accent);
      stripe.position.set(0, 0.31, 0.226);
      stripe.rotation.x = 0.04;
      this.torso.add(stripe);

      // Costas com número.
      const backPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.23, 0.25),
        new THREE.MeshStandardMaterial({ map: numberTexture(), roughness: 0.8 })
      );
      backPlate.position.set(0, 0.32, -0.145);
      backPlate.rotation.y = Math.PI;
      this.torso.add(backPlate);

      // Pescoço e capacete.
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 10), pants);
      neck.position.set(0, 0.53, 0.09);
      this.torso.add(neck);

      this.head = new THREE.Group();
      this.head.position.set(0, 0.64, 0.095);
      this.torso.add(this.head);

      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 14), helmet);
      shell.scale.set(0.98, 1.06, 1.12);
      shell.castShadow = true;
      this.head.add(shell);

      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.14), helmet);
      chin.position.set(0, -0.075, 0.10);
      chin.rotation.x = -0.14;
      chin.castShadow = true;
      this.head.add(chin);

      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.018, 0.16), accent);
      peak.position.set(0, 0.105, 0.10);
      peak.rotation.x = 0.18;
      this.head.add(peak);

      const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.075, 0.03), visor);
      goggles.position.set(0, 0.028, 0.148);
      this.head.add(goggles);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.032, 0.012), accent);
      strap.position.set(0, 0.028, 0.142);
      this.head.add(strap);

      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.005), accent);
      stripe2.position.set(0, 0.045, 0.108);
      stripe2.rotation.x = -0.2;
      this.head.add(stripe2);

      // Ombreiras (referências para os braços).
      this.shoulders = [];
      [-1, 1].forEach(side => {
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 9), accent);
        pad.position.set(side * 0.185, 0.43, 0.055);
        pad.scale.set(1.1, 0.8, 1);
        pad.castShadow = true;
        this.torso.add(pad);
        const anchor = new THREE.Object3D();
        anchor.position.set(side * 0.175, 0.43, 0.075);
        this.torso.add(anchor);
        this.shoulders.push(anchor);
      });

      // Braços dinâmicos (seguem os punhos do guidão).
      this.arms = [];
      [-1, 1].forEach(side => {
        const upper = segment(0.056, jersey);
        const fore = segment(0.047, jersey);
        const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.058, 9, 7), jerseyLight);
        elbowPad.castShadow = true;
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), rubber);
        glove.scale.set(0.9, 0.7, 1.15);
        glove.castShadow = true;
        this.add(upper, fore, elbowPad, glove);
        this.arms.push({ side, upper, fore, elbowPad, glove });
      });

      // Pernas dobradas, botas nos pedais.
      [-1, 1].forEach(side => {
        const hip = new THREE.Vector3(side * 0.13, 0.96, -0.18);
        const knee = new THREE.Vector3(side * 0.245, 0.735, 0.075);
        const ankle = new THREE.Vector3(side * 0.205, 0.335, -0.055);
        const thigh = segment(0.082, pants);
        const shin = segment(0.062, pants);
        placeSegment(thigh, hip, knee);
        placeSegment(shin, knee, ankle);
        this.add(thigh, shin);

        const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), jerseyLight);
        kneePad.scale.set(1, 0.9, 1.1);
        kneePad.position.copy(knee);
        kneePad.castShadow = true;
        this.add(kneePad);

        const bootMesh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.15, 0.26), boot);
        bootMesh.position.set(side * 0.20, 0.285, -0.105);
        bootMesh.rotation.x = -0.08;
        bootMesh.castShadow = true;
        this.add(bootMesh);

        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.28), rubber);
        sole.position.set(side * 0.20, 0.215, -0.105);
        this.add(sole);

        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.06), metal);
        buckle.position.set(side * 0.20, 0.31, -0.02);
        this.add(buckle);
      });

      // Cinta / bolsa pequena nas costas, dá volume à silhueta.
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.08), pants);
      pack.position.set(0, 0.24, -0.16);
      pack.rotation.x = -0.12;
      pack.castShadow = true;
      this.torso.add(pack);
    }

    setMud(amount) {
      const t = Math.max(0, Math.min(1, amount)) * 0.62;
      for (const entry of this.materials) {
        entry.mat.color.copy(entry.base).lerp(MUD, t);
      }
    }

    update(state, dt) {
      const speedFactor = Math.min(1, Math.abs(state.speed) / 10);
      const lean = Math.max(-1, Math.min(1, state.steer || 0)) * speedFactor;

      // Tronco inclina para frente ao frear e abre ao acelerar.
      const accel = Math.max(-8, Math.min(8, state.longAccel || 0));
      const targetPitch = -0.34 + accel * 0.010 + (state.airborne ? -0.06 : 0);
      this.torso.rotation.x += (targetPitch - this.torso.rotation.x) * Math.min(1, dt * 6);
      this.torso.rotation.z += (-lean * 0.13 - this.torso.rotation.z) * Math.min(1, dt * 7);
      this.head.rotation.y += (lean * 0.12 - this.head.rotation.y) * Math.min(1, dt * 5);
      this.torso.updateMatrix();

      // Punhos: posição no espaço da moto, acompanhando a direção.
      const piv = this.bike.direcaoPivo;
      piv.updateMatrix();
      const grips = [
        new THREE.Vector3(-0.36, 0.19, -0.03).applyMatrix4(piv.matrix),
        new THREE.Vector3(0.36, 0.19, -0.03).applyMatrix4(piv.matrix)
      ];

      for (let i = 0; i < this.arms.length; i++) {
        const arm = this.arms[i];
        const shoulder = this.shoulders[i].position.clone().applyMatrix4(this.torso.matrix);
        const hand = grips[i].clone().add(new THREE.Vector3(0, -0.012, -0.022));
        const elbow = shoulder.clone().add(hand).multiplyScalar(0.5);
        elbow.x += arm.side * 0.085;
        elbow.y -= 0.045;
        elbow.z -= 0.035;

        placeSegment(arm.upper, shoulder, elbow);
        placeSegment(arm.fore, elbow, hand);
        arm.elbowPad.position.copy(elbow);
        arm.glove.position.copy(hand);
        arm.glove.rotation.z = arm.side * 0.25;
      }

      this.setMud(state.mud || 0);
    }
  }

  window.Rider = Rider;
})();
