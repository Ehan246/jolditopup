import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PARTICLE_PALETTE,
  TRAIL_PALETTE,
  computeResponsiveParticleConfig,
  createParticles,
  emitTrailSparks,
  findParticleConnections,
  resizeParticlesToViewport,
  stepParticles,
  stepTrailSparks,
  type PointerState,
  type TrailSpark,
} from './particleEngine';

test('computeResponsiveParticleConfig scales smoothly for mobile, tablet, desktop, and reduced motion', () => {
  const mobile = computeResponsiveParticleConfig(390, 844, false, 4);
  const tablet = computeResponsiveParticleConfig(768, 1024, false, 4);
  const desktop = computeResponsiveParticleConfig(1440, 900, false, 8);
  const reduced = computeResponsiveParticleConfig(1440, 900, true, 8);

  assert.ok(mobile.count >= 30 && mobile.count <= 44);
  assert.ok(tablet.count >= 46 && tablet.count <= 68);
  assert.ok(desktop.count >= 66 && desktop.count <= 98);
  assert.ok(mobile.count < desktop.count);
  assert.ok(mobile.maxTrailCount > 0 && desktop.maxTrailCount > mobile.maxTrailCount);

  assert.equal(reduced.reducedMotion, true);
  assert.equal(reduced.interactionRadius, 0);
  assert.equal(reduced.maxSpeed, 0);
  assert.equal(reduced.maxTrailCount, 0);
});

test('createParticles populates purple/blue particles inside viewport bounds', () => {
  let seed = 0.25;
  const deterministicRng = () => {
    seed = (seed + 0.37) % 1;
    return seed;
  };

  const particles = createParticles(20, 390, 844, deterministicRng);
  assert.equal(particles.length, 20);

  for (const p of particles) {
    assert.ok(p.x >= 0 && p.x <= 390);
    assert.ok(p.y >= 0 && p.y <= 844);
    assert.ok(p.radius >= 1.4 && p.radius <= 3.6);
    assert.ok(p.colorIndex >= 0 && p.colorIndex < PARTICLE_PALETTE.length);
  }
});

test('stepParticles reacts to both desktop mouse and mobile touch movement while keeping scroll smooth', () => {
  const particles = [
    {
      x: 200,
      y: 220,
      vx: 0,
      vy: 0,
      baseVx: 0.1,
      baseVy: 0.1,
      radius: 2,
      alpha: 0.8,
      pulsePhase: 0,
      pulseSpeed: 1.5,
      colorIndex: 0,
      boost: 0,
    },
    {
      x: 20,
      y: 20,
      vx: 0,
      vy: 0,
      baseVx: 0.1,
      baseVy: 0.1,
      radius: 2,
      alpha: 0.8,
      pulsePhase: 0,
      pulseSpeed: 1.5,
      colorIndex: 3,
      boost: 0,
    },
  ];

  const touchPointer: PointerState = {
    x: 180,
    y: 220,
    vx: 6,
    vy: -4,
    active: true,
    lastMoveMs: 1000,
    mode: 'touch',
  };

  stepParticles(particles, touchPointer, 390, 844, 0.016, 12, {
    interactionRadius: 140,
    maxSpeed: 2.5,
    reducedMotion: false,
  });

  // Nearby particle is energized and pushed/reactive; distant particle only drifts/scrolls gently
  assert.ok(particles[0].boost > 0.5);
  assert.ok(Math.hypot(particles[0].vx, particles[0].vy) > 0.5);
  assert.equal(particles[1].boost, 0);
  assert.ok(particles[0].x !== 200 || particles[0].y !== 220);
});

test('findParticleConnections pairs only nearby particles within maxDistance', () => {
  const particles = [
    {
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      baseVx: 0,
      baseVy: 0,
      radius: 2,
      alpha: 0.8,
      pulsePhase: 0,
      pulseSpeed: 1,
      colorIndex: 0,
      boost: 0,
    },
    {
      x: 150,
      y: 100,
      vx: 0,
      vy: 0,
      baseVx: 0,
      baseVy: 0,
      radius: 2,
      alpha: 0.8,
      pulsePhase: 0,
      pulseSpeed: 1,
      colorIndex: 4,
      boost: 0.5,
    },
    {
      x: 500,
      y: 500,
      vx: 0,
      vy: 0,
      baseVx: 0,
      baseVy: 0,
      radius: 2,
      alpha: 0.8,
      pulsePhase: 0,
      pulseSpeed: 1,
      colorIndex: 2,
      boost: 0,
    },
  ];

  const links = findParticleConnections(particles, 120);
  assert.equal(links.length, 1);
  assert.equal(links[0].i, 0);
  assert.equal(links[0].j, 1);
  assert.ok(links[0].alpha > 0 && links[0].alpha <= 0.55);
});

test('resizeParticlesToViewport wraps coordinates into resized viewport cleanly', () => {
  const initial = createParticles(50, 1440, 900);
  const resized = resizeParticlesToViewport(initial, 34, 390, 844);
  assert.equal(resized.length, 34);
  for (const p of resized) {
    assert.ok(p.x >= 0 && p.x < 390);
    assert.ok(p.y >= 0 && p.y < 844);
  }
});

test('emitTrailSparks spawns stardust bokeh along mouse/touch path and enforces maxCount', () => {
  let seed = 0.15;
  const rng = () => {
    seed = (seed + 0.29) % 1;
    return seed;
  };

  const sparks: TrailSpark[] = [];
  const spawned = emitTrailSparks(sparks, 100, 200, 190, 240, {
    maxCount: 18,
    mode: 'touch',
    rng,
  });

  assert.ok(spawned >= 8 && spawned <= 12);
  assert.equal(sparks.length, spawned);
  for (const s of sparks) {
    assert.ok(s.colorIndex >= 0 && s.colorIndex < TRAIL_PALETTE.length);
    assert.ok(s.life > 0 && s.life === s.maxLife);
  }

  // Additional burst should respect maxCount cap
  emitTrailSparks(sparks, 190, 240, 320, 310, {
    burst: 16,
    maxCount: 18,
    mode: 'mouse',
    rng,
  });
  assert.equal(sparks.length, 18);
});

test('stepTrailSparks moves sparks with scroll parallax and removes expired sparks', () => {
  const sparks: TrailSpark[] = [
    {
      x: 200,
      y: 300,
      vx: 2,
      vy: -1,
      radius: 4,
      life: 0.4,
      maxLife: 0.8,
      colorIndex: 0,
      twinklePhase: 0,
      isBokeh: true,
    },
    {
      x: 150,
      y: 250,
      vx: 1,
      vy: 1,
      radius: 1.5,
      life: 0.02,
      maxLife: 0.5,
      colorIndex: 1,
      twinklePhase: 0,
      isBokeh: false,
    },
  ];

  stepTrailSparks(sparks, 0.04, 20);
  assert.equal(sparks.length, 1);
  assert.ok(sparks[0].x > 200);
  assert.ok(sparks[0].y < 300);
  assert.ok(sparks[0].life < 0.4);
});

