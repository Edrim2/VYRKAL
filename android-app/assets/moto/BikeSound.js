// Som procedural por moto (cilindros, redline e caráter individuais).
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const CARATER = {
    mt09: { detune: 0, grave: 1.0, tipo: 'triple' },
    crf250: { detune: 2, grave: 1.3, tipo: 'single' },
    cbr600: { detune: -2, grave: 0.8, tipo: 'four' },
    gsxr1000: { detune: -4, grave: 0.7, tipo: 'four' },
    africa: { detune: 1, grave: 1.1, tipo: 'twin' },
    v4: { detune: -3, grave: 0.75, tipo: 'v4' },
  };

  class SomMoto {
    constructor(id) {
      this.id = id; this.ctx = null; this.ligado = true; this._f = 20;
      this.car = CARATER[id] || CARATER.mt09;
    }
    iniciar() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.saida = c.createGain(); this.saida.gain.value = this.ligado ? 0.7 : 0;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 3;
      this.saida.connect(comp); comp.connect(c.destination);
      this.motor = c.createGain(); this.motor.gain.value = 1;
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900; this.lp.Q.value = 1.2;
      this.motor.connect(this.lp); this.lp.connect(this.saida);

      this.oscs = []; this.gains = [];
      const harm = [1, 2, 3, 4, 5, 6], pesos = [1, 0.55, 0.38, 0.2, 0.12, 0.07];
      for (let i = 0; i < harm.length; i++) {
        const o = c.createOscillator();
        o.type = i === 0 ? 'sawtooth' : 'sine';
        o.frequency.value = 20 * harm[i] + this.car.detune;
        const g = c.createGain(); g.gain.value = 0;
        o.connect(g); g.connect(this.motor); o.start();
        this.oscs.push({ o, h: harm[i] }); this.gains.push({ g, w: pesos[i] });
      }
      this.nR = this._ruido();
      this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 900; this.bp.Q.value = 0.8;
      this.gR = c.createGain(); this.gR.gain.value = 0;
      this.nR.connect(this.bp); this.bp.connect(this.gR); this.gR.connect(this.saida);
      this.nV = this._ruido();
      const lv = c.createBiquadFilter(); lv.type = 'lowpass'; lv.frequency.value = 800;
      this.gV = c.createGain(); this.gV.gain.value = 0;
      this.nV.connect(lv); lv.connect(this.gV); this.gV.connect(this.saida);
      this.p = c.createOscillator(); this.p.type = 'sawtooth'; this.p.frequency.value = 80;
      this.gP = c.createGain(); this.gP.gain.value = 0;
      this.p.connect(this.gP); this.gP.connect(this.saida); this.p.start();
      this.nR.start(); this.nV.start();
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
      const g = c.createGain(); g.gain.value = 0.2 * i;
      s.connect(f); f.connect(g); g.connect(this.saida); s.start();
    }
    thump(i = 1) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.18);
      const g = c.createGain();
      g.gain.setValueAtTime(0.45 * i * this.car.grave, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g); g.connect(this.saida); o.start(t); o.stop(t + 0.26);
      this.estouro(1.3 * i);
    }
    trocaMarcha(severo) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(severo ? 80 : 60, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.1);
      const g = c.createGain();
      g.gain.setValueAtTime(severo ? 0.35 : 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g); g.connect(this.saida); o.start(t); o.stop(t + 0.15);
      this.estouro(severo ? 1.1 : 0.5);
    }
    setLigado(on) { this.ligado = on; if (this.ctx) this.saida.gain.setTargetAtTime(on ? 0.7 : 0, this.ctx.currentTime, 0.05); }

    atualizar(s, dt) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const rN = clamp(s.rpm / s.redline, 0, 1.1);
      const ligado = s.motor && s.rpm > 200;
      const pulsos = this.car.tipo === 'single' ? 0.5 : this.car.tipo === 'twin' ? 1 : this.car.tipo === 'v4' ? 2 : 1.5;
      const alvo = Math.max(10, (s.rpm / 60) * pulsos);
      this._f += (alvo - this._f) * 0.3;
      const carga = 0.2 + 0.8 * s.thr;
      for (let i = 0; i < this.oscs.length; i++) {
        this.oscs[i].o.frequency.setTargetAtTime(this._f * this.oscs[i].h + this.car.detune, t, 0.02);
        this.gains[i].g.gain.setTargetAtTime(ligado ? 0.15 * carga * this.gains[i].w * (0.4 + 0.6 * rN) * this.car.grave : 0, t, 0.05);
      }
      this.lp.frequency.setTargetAtTime(500 + 2600 * carga * rN, t, 0.06);
      this.gR.gain.setTargetAtTime(ligado ? 0.02 + 0.07 * carga * rN : 0, t, 0.08);
      this.bp.frequency.setTargetAtTime(700 + 1800 * rN, t, 0.06);
      this.gV.gain.setTargetAtTime(Math.min(0.18, Math.pow(Math.min(40, Math.abs(s.v)), 2) * 0.0003), t, 0.2);
      this.gP.gain.setTargetAtTime(s.cranking ? 0.06 : 0, t, 0.03);
      if (ligado && s.thr < 0.12 && s.gear > 0 && rN > 0.4 && Math.random() < dt * 4) this.estouro(0.6);
    }
  }

  window.SomMoto = SomMoto;
  window.CARATER_MOTO = CARATER;
})();
