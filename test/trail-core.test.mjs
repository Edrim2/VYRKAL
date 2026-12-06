import test from 'node:test';
import assert from 'node:assert/strict';
import core from '../web-preview/trail-core.js';

const {
  createWorld,
  createBikeState,
  stepBike,
  updateProgress,
  resetBike,
  clamp
} = core;

// Piloto automático simples: olha alguns metros à frente na trilha.
function steerTowards(world, state, lookAhead) {
  const nt = world.nearestTrack(state.x, state.z);
  const target = world.trackPointAt(nt.s + lookAhead + Math.abs(state.speed) * 0.4);
  const desired = Math.atan2(target.x - state.x, target.z - state.z);
  let delta = desired - state.yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return clamp(-delta * 2.6, -1, 1);
}

test('mundo é determinístico, fechado e sem alturas inválidas', () => {
  const a = createWorld();
  const b = createWorld();
  assert.equal(a.trackLength, b.trackLength);
  assert.ok(a.trackLength > 1800, 'circuito longo o bastante');
  assert.ok(a.trackLength < 3500, 'circuito não é infinito');
  assert.equal(a.checkpoints.length, 6);
  assert.equal(a.mudZones.length, 4);

  const first = a.trackPointAt(0);
  const wrapped = a.trackPointAt(a.trackLength);
  assert.ok(Math.hypot(first.x - wrapped.x, first.z - wrapped.z) < 1e-6, 'circuito fecha');

  for (let z = -a.half; z <= a.half; z += 50) {
    for (let x = -a.half; x <= a.half; x += 50) {
      const h = a.heightAt(x, z);
      assert.ok(Number.isFinite(h), `altura inválida em ${x},${z}`);
      assert.ok(h > -200 && h < 400, `altura fora de faixa em ${x},${z}: ${h}`);
    }
  }
});

test('início, checkpoints e pontos de lama ficam sobre a trilha', () => {
  const world = createWorld();
  const start = world.startPoint;
  assert.ok(world.nearestTrack(start.x, start.z).dist < world.trackHalfWidth + 1);

  for (const cp of world.checkpoints) {
    assert.ok(world.nearestTrack(cp.x, cp.z).dist < 1.5, `checkpoint ${cp.index} fora da trilha`);
    assert.ok(Math.abs(cp.fraction - cp.index * 0.15) < 0.16);
  }

  for (const mud of world.mudZones) {
    assert.equal(world.surfaceAt(mud.x, mud.z).id, 'lama');
    assert.ok(world.mudAt(mud.x, mud.z) > 0.9);
  }
});

test('acelerar ganha velocidade e frear para a moto', () => {
  const world = createWorld();
  const state = createBikeState(world);

  for (let i = 0; i < 60 * 5; i++) {
    stepBike(world, state, { throttle: true, steer: 0 }, 1 / 60);
  }
  assert.ok(state.speed > 8, `deveria acelerar, ficou em ${state.speed.toFixed(2)} m/s`);

  const speedBefore = state.speed;
  for (let i = 0; i < 60 * 6; i++) {
    stepBike(world, state, { brake: true, steer: 0 }, 1 / 60);
  }
  assert.ok(state.speed < speedBefore, 'freio reduz a velocidade');
  assert.ok(state.speed <= 1.0, `freio deveria parar, ficou em ${state.speed.toFixed(2)} m/s`);
});

test('lama oferece mais resistência que terra batida', () => {
  const world = createWorld();
  const mudZone = world.mudZones[0];

  const inMud = createBikeState(world);
  inMud.x = mudZone.x;
  inMud.z = mudZone.z;
  inMud.y = world.heightAt(inMud.x, inMud.z);
  inMud.yaw = Math.atan2(mudZone.tx, mudZone.tz);
  inMud.speed = 12;

  const onDirt = createBikeState(world);
  onDirt.speed = 12;

  for (let i = 0; i < 60; i++) {
    stepBike(world, inMud, { steer: 0 }, 1 / 60);
    stepBike(world, onDirt, { steer: 0 }, 1 / 60);
  }

  assert.ok(inMud.mud > 0.2, 'moto suja na lama');
  assert.ok(inMud.speed < onDirt.speed, `lama ${inMud.speed.toFixed(2)} deveria ser mais lenta que terra ${onDirt.speed.toFixed(2)}`);
  assert.equal(world.surfaceAt(mudZone.x, mudZone.z).id, 'lama');
});

test('checkpoints precisam ser feitos em ordem e a volta conta no fim', () => {
  const world = createWorld();
  const state = createBikeState(world);
  state.running = true;

  // Pular direto para o checkpoint 2 não deve contar o 1.
  const cp2 = world.checkpoints[1];
  state.x = cp2.x;
  state.z = cp2.z;
  updateProgress(world, state, 0.1);
  assert.equal(state.nextCp, 0, 'checkpoint fora de ordem não conta');

  for (const cp of world.checkpoints) {
    state.x = cp.x;
    state.z = cp.z;
    updateProgress(world, state, 0.5);
  }
  assert.equal(state.nextCp, world.checkpoints.length);

  const st = world.startLine;
  state.x = st.x;
  state.z = st.z;
  updateProgress(world, state, 0.5);
  assert.equal(state.lap, 1);
  assert.ok(state.lastLap > 0.9);
  assert.equal(state.nextCp, 0);
  assert.ok(state.justFinished);
});

test('saltos: uma volta completa tem ar e termina', () => {
  const world = createWorld();
  const state = createBikeState(world);
  let airborneEvents = 0;
  let wasAirborne = false;

  for (let i = 0; i < 60 * 190; i++) {
    const steer = steerTowards(world, state, 20);
    stepBike(world, state, { throttle: true, steer }, 1 / 60);
    updateProgress(world, state, 1 / 60);
    if (state.airborne && !wasAirborne) airborneEvents++;
    wasAirborne = state.airborne;
    if (state.lap > 0) break;
  }

  assert.ok(airborneEvents >= 2, `esperava saltos, houve ${airborneEvents}`);
  assert.equal(state.lap, 1, 'o piloto automático deve completar uma volta');
  assert.ok(state.lastLap > 60, 'volta tem duração plausível');
});

test('reset devolve a moto para a trilha', () => {
  const world = createWorld();
  const state = createBikeState(world);
  state.x = 550;
  state.z = -550;
  state.speed = 20;
  state.airborne = true;

  resetBike(world, state);
  assert.ok(world.nearestTrack(state.x, state.z).dist < 1);
  assert.equal(state.speed, 0);
  assert.equal(state.airborne, false);
});

test('entrada aleatória não produz NaN nem explode a física', () => {
  const world = createWorld();
  const state = createBikeState(world);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < 60 * 25; i++) {
    const input = {
      throttle: random() > 0.25,
      brake: random() > 0.85,
      steer: random() * 2 - 1
    };
    stepBike(world, state, input, 1 / 60);
    updateProgress(world, state, 1 / 60);
    assert.ok(Number.isFinite(state.x) && Number.isFinite(state.z), 'posição NaN');
    assert.ok(Number.isFinite(state.speed) && Math.abs(state.speed) < 40, 'velocidade absurda');
    assert.ok(Number.isFinite(state.y), 'altura NaN');
  }
});
