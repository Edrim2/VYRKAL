// Motor de som sintetizado com Web Audio: pulso de escape de um monocilíndrico 4T,
// admissão, ruído mecânico, estouros na desaceleração, vento, motor de partida e troca de marcha.
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class SomMoto {
    constructor() {
      this.ctx = null;
      this.ligado = true;
    }

    iniciar() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();

      this.saida = c.createGain();
      this.saida.gain.value = this.ligado ? 0.8 : 0;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3.5;
      comp.attack.value = 0.004; comp.release.value = 0.18;
      this.saida.connect(comp); comp.connect(c.destination);

      this.verb = c.createConvolver();
      this.verb.buffer = this._ir(1.4, 3.2);
      const vw = c.createGain(); vw.gain.value = 0.28;
      this.verb.connect(vw); vw.connect(this.saida);

      this.motor = c.createGain(); this.motor.gain.value = 1;
      this.motor.connect(this.saida); this.motor.connect(this.verb);

      const N = 40, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) im[n] = (1 / Math.pow(n, 1.15)) * (n % 2 ? 1 : 0.6) * (n < 12 ? 1 : 0.5);
      this.onda = c.createPeriodicWave(re, im);
      this.osc = c.createOscillator(); this.osc.setPeriodicWave(this.onda); this.osc.frequency.value = 12;
      this.gOsc = c.createGain(); this.gOsc.gain.value = 0;
      this.sub = c.createOscillator(); this.sub.type = 'sine'; this.sub.frequency.value = 6;
      this.gSub = c.createGain(); this.gSub.gain.value = 0;
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.lp.Q.value = 1.6;
      this.osc.connect(this.gOsc); this.gOsc.connect(this.lp);
      this.sub.connect(this.gSub); this.gSub.connect(this.lp);
      this.lp.connect(this.motor);

      this.nRuido = this._fonteRuido();
      this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 700; this.bp.Q.value = 0.9;
      this.gRuido = c.createGain(); this.gRuido.gain.value = 0;
      this.nRuido.connect(this.bp); this.bp.connect(this.gRuido); this.gRuido.connect(this.motor);

      this.nTique = this._fonteRuido();
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
      this.gTique = c.createGain(); this.gTique.gain.value = 0;
      this.nTique.connect(hp); hp.connect(this.gTique); this.gTique.connect(this.motor);

      this.nVento = this._fonteRuido();
      const lv = c.createBiquadFilter(); lv.type = 'lowpass'; lv.frequency.value = 900;
      this.gVento = c.createGain(); this.gVento.gain.value = 0;
      this.nVento.connect(lv); lv.connect(this.gVento); this.gVento.connect(this.saida);

      this.partida = c.createOscillator(); this.partida.type = 'sawtooth'; this.partida.frequency.value = 90;
      this.gPartida = c.createGain(); this.gPartida.gain.value = 0;
      this.partida.connect(this.gPartida); this.gPartida.connect(this.saida);
      this.nPartida = this._fonteRuido();
      const hpP = c.createBiquadFilter(); hpP.type = 'highpass'; hpP.frequency.value = 1500;
      this.gPartidaR = c.createGain(); this.gPartidaR.gain.value = 0;
      this.nPartida.connect(hpP); hpP.connect(this.gPartidaR); this.gPartidaR.connect(this.saida);

      this.osc.start(); this.sub.start(); this.partida.start();
      this.nRuido.start(); this.nTique.start(); this.nVento.start(); this.nPartida.start();
      this.bufPop = this._pop();
    }

    _fonteRuido() {
      const c = this.ctx;
      const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      return s;
    }
    _ir(seg, dec) {
      const c = this.ctx, n = Math.floor(c.sampleRate * seg);
      const b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, dec);
      }
      return b;
    }
    _pop() {
      const c = this.ctx, n = Math.floor(c.sampleRate * 0.09);
      const b = c.createBuffer(1, n, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5);
      return b;
    }

    estouro(intensidade = 1) {
      if (!this.ctx) return;
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.bufPop;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 400;
      const g = c.createGain(); g.gain.value = 0.28 * intensidade;
      s.connect(f); f.connect(g); g.connect(this.motor);
      s.start();
    }

    trocaMarcha(severo) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(severo ? 90 : 70, t);
      o.frequency.exponentialRampToValueAtTime(35, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(severo ? 0.6 : 0.35, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g); g.connect(this.saida);
      o.start(t); o.stop(t + 0.17);
      const s = c.createBufferSource(); s.buffer = this.bufPop;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g2 = c.createGain(); g2.gain.value = severo ? 0.5 : 0.25;
      s.connect(f); f.connect(g2); g2.connect(this.saida);
      s.start(t);
    }

    setLigado(on) {
      this.ligado = on;
      if (this.ctx) this.saida.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
    }

    atualizar(s, dt) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, tc = 0.04;
      const rN = clamp(s.rpm / s.redline, 0, 1.1);
      const ligado = s.motor && s.rpm > 200;
      this._f = this._f ? this._f + (Math.max(8, s.rpm / 120) - this._f) * 0.25 : Math.max(8, s.rpm / 120);
      const f = this._f;
      this.osc.frequency.setTargetAtTime(f, t, 0.015);
      this.sub.frequency.setTargetAtTime(f / 2, t, 0.015);

      const carga = 0.18 + 0.82 * s.thr;
      this.gOsc.gain.setTargetAtTime(ligado ? 0.32 * carga * (0.35 + 0.65 * rN) : 0, t, 0.05);
      this.gSub.gain.setTargetAtTime(ligado ? 0.20 * carga : 0, t, 0.05);
      this.lp.frequency.setTargetAtTime(380 + 2200 * carga * rN + 300 * rN, t, 0.05);
      this.gRuido.gain.setTargetAtTime(ligado ? 0.02 + 0.08 * carga * rN : 0, t, 0.08);
      this.bp.frequency.setTargetAtTime(500 + 2000 * rN, t, 0.05);
      this.gTique.gain.setTargetAtTime(ligado ? 0.008 + 0.03 * rN : 0, t, 0.08);

      const v = Math.min(40, Math.abs(s.v));
      this.gVento.gain.setTargetAtTime(Math.min(0.22, v * v * 0.00035), t, 0.2);

      this.gPartida.gain.setTargetAtTime(s.cranking ? 0.09 : 0, t, 0.03);
      this.gPartidaR.gain.setTargetAtTime(s.cranking ? 0.05 : 0, t, 0.03);

      if (ligado && s.thr < 0.12 && s.gear > 0 && s.e > 0.5 && rN > 0.35) {
        const taxa = 0.8 + 6 * rN;
        if (Math.random() < taxa * dt) this.estouro(0.6 + 0.6 * Math.random());
      }
    }
  }

  window.CRF250FSound = new SomMoto();
})();
