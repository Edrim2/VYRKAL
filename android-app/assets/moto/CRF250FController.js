// Controle da moto: direção, compressão, balança, rolagem, wireframe e seleção de peças.
(function () {
  const C = window.CRF250FConfig;
  const G = window.CRF250FGeometry;

  class CRF250FController {
    constructor(moto) {
      this.moto = moto;
      this.raioFrente = C.roda.dianteira.aro * 0.0254 / 2 + C.roda.dianteira.altura;
      this.raioTras = C.roda.traseira.aro * 0.0254 / 2 + C.roda.traseira.altura;
    }

    setDirecao(rad) {
      const lim = C.direcao.limiteDirecao;
      const a = Math.max(-lim, Math.min(lim, rad));
      this.moto.direcaoPivo.quaternion.setFromAxisAngle(this.moto.eixoDirecao, a);
      return a;
    }

    setCompressao(m) {
      const c = Math.max(0, Math.min(C.direcao.curso, m));
      this.moto.partes.ForkSliders.position.copy(this.moto.eixoDirecao).multiplyScalar(this.moto.comprimentoGarfo - c);
      return c;
    }

    setBalanca(rad) {
      const [mn, mx] = C.limiteBalanca;
      const a = Math.max(mn, Math.min(mx, rad));
      this.moto.balanca.rotation.x = a;
      this.moto.atualizar();
      return a;
    }

    setRolagem(d) {
      this.moto.rodaFrente.spinner.rotation.z = d / this.raioFrente;
      this.moto.rodaTraseira.spinner.rotation.z = d / this.raioTras;
      G.posicionaElos(this.moto.corrente, d * (this.moto.rCoroa / this.raioTras));
      return d;
    }

    setWireframe(on) {
      this.moto.traverse(o => {
        if (!o.isMesh) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.wireframe = on; });
      });
    }

    identificar(objeto) {
      let o = objeto;
      while (o && !(o.userData && o.userData.parte)) o = o.parent;
      return o || null;
    }

    resetar() {
      this.setDirecao(0);
      this.setCompressao(0);
      this.setBalanca(0);
      this.setRolagem(0);
    }
  }

  window.CRF250FController = CRF250FController;
})();
