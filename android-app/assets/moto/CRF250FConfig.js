// Parâmetros em metros. Valores APROXIMADOS para proporção.
// Conferir com a ficha técnica oficial da Honda antes de usar como medida real.
(function () {
  window.CRF250FConfig = {
    entreeixos: 1.42,
    alturaSelim: 0.91,
    temFarol: false,
    roda: {
      dianteira: { aro: 21, pneu: '80/100-21', largura: 0.08, altura: 0.08, raios: 36 },
      traseira:  { aro: 18, pneu: '100/100-18', largura: 0.10, altura: 0.10, raios: 36, coroa: 51 },
    },
    eixoDianteiro: [0, 0.347, 0.71],
    eixoTraseiro:  [0, 0.329, -0.71],
    direcao: {
      topo: [0, 0.92, 0.45],
      garfoEntreeixo: 0.20,
      tuboExterno: 0.0215,
      tuboInterno: 0.0185,
      curso: 0.285,
      limiteDirecao: 0.6,
    },
    pivoOscilante: [0, 0.36, -0.30],
    pontoAmortecedorSuperior: [0, 0.84, -0.42],
    pontoAmortecedorInferior: [0, 0.08, -0.12],
    limiteBalanca: [-0.15, 0.35],
    motor: [0, 0.36, 0.02],
    tanque: [0, 0.90, 0.15],
    quadroRaio: 0.016,
    corrente: { passo: 0.0159, x: 0.09, pinhaoDentes: 14, pinhaoY: 0.30, pinhaoZ: 0.02 },
  };
})();
