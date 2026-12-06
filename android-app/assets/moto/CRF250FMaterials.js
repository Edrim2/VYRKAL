// Materiais PBR. Roughness e metalness por tipo de superfície.
(function () {
  function texturaRuido(tam, variacao, base) {
    const c = document.createElement('canvas');
    c.width = c.height = tam;
    const g = c.getContext('2d');
    const img = g.createImageData(tam, tam);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = base + (Math.random() - 0.5) * variacao;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  window.CRF250FMaterials = {
    criar() {
      const ruidoBorracha = texturaRuido(256, 110, 128);
      const ruidoBanco = texturaRuido(256, 70, 128);
      return {
        plasticoVermelho: new THREE.MeshPhysicalMaterial({ color: 0xc8102e, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
        quadro: new THREE.MeshStandardMaterial({ color: 0xb01e26, roughness: 0.4, metalness: 0.5 }),
        plasticoPreto: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 }),
        metalPintado: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.55, metalness: 0.35 }),
        aluminioEscovado: new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.32, metalness: 1 }),
        aroAnodizado: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.35, metalness: 0.6 }),
        aco: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.45, metalness: 1 }),
        acoDupla: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.45, metalness: 1, side: THREE.DoubleSide }),
        discoFreio: new THREE.MeshStandardMaterial({ color: 0x8d9399, roughness: 0.4, metalness: 0.9, side: THREE.DoubleSide }),
        cromo: new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.12, metalness: 1 }),
        borrachaTexturizada: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.92, bumpMap: ruidoBorracha, bumpScale: 2 }),
        metalOxidado: new THREE.MeshStandardMaterial({ color: 0x5b3d2c, roughness: 0.85, metalness: 0.4 }),
        bancoTexturizado: new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.95, bumpMap: ruidoBanco, bumpScale: 1.5 }),
        rotuloBranco: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }),
        lanternaVermelha: new THREE.MeshStandardMaterial({ color: 0x8a0000, emissive: 0x330000, roughness: 0.2 }),
        escapamento: new THREE.MeshStandardMaterial({ color: 0x6d6f73, roughness: 0.6, metalness: 0.8 }),
      };
    }
  };
})();
