// Som do Yamaha MT-09 (CP3 3 cilindros, 890cc) sintetizado.
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class SomMT09 {
    constructor() { this.ctx = null; this.ligado = true; this._f = 20; }

    iniciar() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();

      this.saida = c.createGain(); this.saida.gain.value = this.ligado ? 0.75 : 0;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 3;
      comp.attack.value = 0.005; comp.release.value = 0.2;
      this.saida.connect(comp); comp.connect(c.destination);

      this.motor = c.createGain(); this.motor.gain.value = 1; this.motor.connect(this.saida);

      // 3 cilindros: 1.5 pulsos por volta
      this.oscs = [];
      this.gains = [];
      const harm = [1, 2, 3, 4, 5, 6];
      const pesos = [1, 0.55, 0.4, 0.22, 0.14, 0.08];
      for (let i = 0; i < harm.length; i++) {
        const o = c.createOscillator(); o.type = i === 0 ? 'sawtooth' : 'sine';
        o.frequency.value = 20 * harm[i];
        const g = c.createGain(); g.gain.value = 0;
        o.connect(g); g.connect(this.motor);
        o.start();
        this.oscs.push({ o, h: harm[i] });
        this.gains.push({ g, w: pesos[i] });
      }

      // Filtro de escape
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900; this.lp.Q.value = 1.2;
      this.motor.disconnect(); this.motor.connect(this.lp); this.lp.connect(this.saida);

      // Admissão
      this.nR = this._ruido();
      this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 900; this.bp.Q.value = 0.8;
      this.gR = c.createGain(); this.gR.gain.value = 0;
      this.nR.connect(this.bp); this.bp.connect(this.gR); this.gR.connect(this.saida);

      // Vento
      this.nV = this._ruido();
      const lv = c.createBiquadFilter(); lv.type = 'lowpass'; lv.frequency.value = 800;
      this.gV = c.createGain(); this.gV.gain.value = 0;
      this.nV.connect(lv); lv.connect(this.gV); this.gV.connect(this.saida);

      // Partida
      this.p = c.createOscillator(); this.p.type = 'sawtooth'; this.p.frequency.value = 80;
      this.gP = c.createGain(); this.gP.gain.value = 0;
      this.p.connect(this.gP); this.gP.connect(this.saida); this.p.start();
      this.nP = this._ruido();
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
      this.gPR = c.createGain(); this.gPR.gain.value = 0;
      this.nP.connect(hp); hp.connect(this.gPR); this.gPR.connect(this.saida);

      this.nR.start(); this.nV.start(); this.nP.start();
      this.bufPop = this._pop();
    }

    _ruido() {
      const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
    }
    _pop() {
      const c = this.ctx, n = Math.floor(c.sampleRate * 0.08), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5);
      return b;
    }

    estouro(i = 1) {
      if (!this.ctx) return;
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.bufPop;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 500;
      const g = c.createGain(); g.gain.value = 0.22 * i;
      s.connect(f); f.connect(g); g.connect(this.saida); s.start();
    }

    thump(i = 1) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
      const g = c.createGain();
      g.gain.setValueAtTime(0.5 * i, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g); g.connect(this.saida); o.start(t); o.stop(t + 0.24);
      this.estouro(1.4 * i);
    }

    trocaMarcha(severo) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(severo ? 80 : 60, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.1);
      const g = c.createGain();
      g.gain.setValueAtTime(severo ? 0.4 : 0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g); g.connect(this.saida); o.start(t); o.stop(t + 0.15);
      this.estouro(severo ? 1.2 : 0.6);
    }

    setLigado(on) {
      this.ligado = on;
      if (this.ctx) this.saida.gain.setTargetAtTime(on ? 0.75 : 0, this.ctx.currentTime, 0.05);
    }

    atualizar(s, dt) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const rN = clamp(s.rpm / s.redline, 0, 1.1);
      const ligado = s.motor && s.rpm > 200;
      const alvo = Math.max(10, (s.rpm / 60) * 1.5);   // 3 cilindros
      this._f += (alvo - this._f) * 0.3;
      const carga = 0.2 + 0.8 * s.thr;

      for (let i = 0; i < this.oscs.length; i++) {
        this.oscs[i].o.frequency.setTargetAtTime(this._f * this.oscs[i].h, t, 0.02);
        this.gains[i].g.gain.setTargetAtTime(ligado ? 0.16 * carga * this.gains[i].w * (0.4 + 0.6 * rN) : 0, t, 0.05);
      }
      this.lp.frequency.setTargetAtTime(500 + 2600 * carga * rN, t, 0.06);
      this.gR.gain.setTargetAtTime(ligado ? 0.02 + 0.07 * carga * rN : 0, t, 0.08);
      this.bp.frequency.setTargetAtTime(700 + 1800 * rN, t, 0.06);
      this.gV.gain.setTargetAtTime(Math.min(0.18, Math.pow(Math.min(40, Math.abs(s.v)), 2) * 0.0003), t, 0.2);
      this.gP.gain.setTargetAtTime(s.cranking ? 0.07 : 0, t, 0.03);
      this.gPR.gain.setTargetAtTime(s.cranking ? 0.04 : 0, t, 0.03);

      if (ligado && s.thr < 0.12 && s.gear > 0 && rN > 0.4 && Math.random() < dt * 4) this.estouro(0.7);
    }
  }

  window.MT09Sound = new SomMT09();
})();
