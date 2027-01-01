import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PARTICLE_PALETTE,
  computeResponsiveParticleConfig,
  createParticles,
  findParticleConnections,
  resizeParticlesToViewport,
  stepParticles,
  type PointerState,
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

  assert.equal(reduced.reducedMotion, true);
  assert.equal(reduced.interactionRadius, 0);
  assert.equal(reduced.maxSpeed, 0);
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

test('CursorStardustOverlay is removed while ParticleBackground remains wired in App.tsx', () => {
  const rootDir = path.resolve(import.meta.dirname, '..', '..');
  const stardustPath = path.join(rootDir, 'src', 'components', 'CursorStardustOverlay.tsx');
  const particleBgPath = path.join(rootDir, 'src', 'components', 'ParticleBackground.tsx');
  const appPath = path.join(rootDir, 'src', 'App.tsx');

  assert.equal(fs.existsSync(stardustPath), false);
  assert.equal(fs.existsSync(particleBgPath), true);

  const appSource = fs.readFileSync(appPath, 'utf8');
  assert.equal(appSource.includes('CursorStardustOverlay'), false);
  assert.equal(appSource.includes('<ParticleBackground />'), true);
});


