export interface ParticleColorStop {
  core: string;
  glow: string;
  rgb: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  alpha: number;
  pulsePhase: number;
  pulseSpeed: number;
  colorIndex: number;
  boost: number;
}

export interface PointerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
  lastMoveMs: number;
  mode: 'mouse' | 'touch' | 'none';
}

export interface ParticleConfig {
  count: number;
  connectionDistance: number;
  interactionRadius: number;
  pointerConnectionDistance: number;
  maxSpeed: number;
  maxTrailCount: number;
  reducedMotion: boolean;
}

export interface ParticleConnection {
  i: number;
  j: number;
  alpha: number;
}

export interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  colorIndex: number;
  twinklePhase: number;
  isBokeh: boolean;
}

export const PARTICLE_PALETTE: readonly ParticleColorStop[] = [
  { core: '#c084fc', glow: 'rgba(168, 85, 247, 0.36)', rgb: '168, 85, 247' },
  { core: '#a78bfa', glow: 'rgba(139, 92, 246, 0.34)', rgb: '139, 92, 246' },
  { core: '#818cf8', glow: 'rgba(99, 102, 241, 0.34)', rgb: '99, 102, 241' },
  { core: '#60a5fa', glow: 'rgba(59, 130, 246, 0.34)', rgb: '59, 130, 246' },
  { core: '#38bdf8', glow: 'rgba(56, 189, 248, 0.34)', rgb: '56, 189, 248' },
] as const;

export const TRAIL_PALETTE: readonly { coreRgb: string; haloRgb: string }[] = [
  { coreRgb: '255, 255, 255', haloRgb: '147, 197, 253' },
  { coreRgb: '239, 246, 255', haloRgb: '125, 211, 252' },
  { coreRgb: '245, 243, 255', haloRgb: '192, 132, 252' },
  { coreRgb: '224, 242, 254', haloRgb: '165, 180, 252' },
] as const;

export function computeResponsiveParticleConfig(
  width: number,
  height: number,
  reducedMotion = false,
  hardwareConcurrency = 4
): ParticleConfig {
  const safeWidth = Math.max(320, width || 1280);
  const safeHeight = Math.max(320, height || 720);
  const area = safeWidth * safeHeight;
  const isMobile = safeWidth < 640;
  const isTablet = safeWidth >= 640 && safeWidth < 1024;
  const isLowCoreDevice = hardwareConcurrency > 0 && hardwareConcurrency <= 2;

  if (reducedMotion) {
    return {
      count: isMobile ? 22 : 34,
      connectionDistance: isMobile ? 96 : 120,
      interactionRadius: 0,
      pointerConnectionDistance: 0,
      maxSpeed: 0,
      maxTrailCount: 0,
      reducedMotion: true,
    };
  }

  let baseCount: number;
  if (isMobile) {
    baseCount = Math.round(Math.min(44, Math.max(30, area / 9000)));
  } else if (isTablet) {
    baseCount = Math.round(Math.min(68, Math.max(46, area / 13500)));
  } else {
    baseCount = Math.round(Math.min(98, Math.max(66, area / 14500)));
  }

  if (isLowCoreDevice) {
    baseCount = Math.max(24, Math.round(baseCount * 0.72));
  }

  const maxTrailCount = isLowCoreDevice ? 60 : isMobile ? 95 : isTablet ? 120 : 150;

  return {
    count: baseCount,
    connectionDistance: isMobile ? 105 : isTablet ? 124 : 138,
    interactionRadius: isMobile ? 135 : isTablet ? 155 : 175,
    pointerConnectionDistance: isMobile ? 125 : 155,
    maxSpeed: isMobile ? 2.4 : 2.9,
    maxTrailCount,
    reducedMotion: false,
  };
}

export function createParticles(
  count: number,
  width: number,
  height: number,
  rng: () => number = Math.random
): Particle[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const list: Particle[] = [];

  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const speed = 0.18 + rng() * 0.36;
    const baseVx = Math.cos(angle) * speed;
    const baseVy = Math.sin(angle) * speed;

    list.push({
      x: rng() * w,
      y: rng() * h,
      vx: baseVx,
      vy: baseVy,
      baseVx,
      baseVy,
      radius: 1.4 + rng() * 2.1,
      alpha: 0.45 + rng() * 0.45,
      pulsePhase: rng() * Math.PI * 2,
      pulseSpeed: 1.2 + rng() * 1.6,
      colorIndex: i % PARTICLE_PALETTE.length,
      boost: 0,
    });
  }

  return list;
}

export function resizeParticlesToViewport(
  existing: Particle[],
  targetCount: number,
  width: number,
  height: number,
  rng: () => number = Math.random
): Particle[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const next = existing.slice(0, targetCount).map((p) => ({
    ...p,
    x: ((p.x % w) + w) % w,
    y: ((p.y % h) + h) % h,
  }));

  if (next.length < targetCount) {
    const extra = createParticles(targetCount - next.length, w, h, rng);
    next.push(...extra);
  }

  return next;
}

export function stepParticles(
  particles: Particle[],
  pointer: PointerState,
  width: number,
  height: number,
  deltaSec: number,
  scrollImpulseY = 0,
  config?: Pick<ParticleConfig, 'interactionRadius' | 'maxSpeed' | 'reducedMotion'>
): void {
  if (config?.reducedMotion) return;

  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const dt = Math.min(0.05, Math.max(0.004, deltaSec || 0.016));
  const frameScale = dt * 60;
  const radius = config?.interactionRadius ?? 165;
  const maxSpeed = config?.maxSpeed ?? 2.8;
  const margin = 18;
  const parallaxShift = Math.max(-16, Math.min(16, scrollImpulseY * 0.14));

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.pulsePhase += p.pulseSpeed * dt;

    // Gentle drift restoration back toward ambient velocity
    p.vx += (p.baseVx - p.vx) * 0.025 * frameScale;
    p.vy += (p.baseVy - p.vy) * 0.025 * frameScale;
    p.boost *= Math.pow(0.92, frameScale);

    if (pointer.active && radius > 0) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      const radiusSq = radius * radius;

      if (distSq < radiusSq && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const falloff = 1 - dist / radius;
        const nx = dx / dist;
        const ny = dy / dist;

        // Smooth radial repulsion + tangential swirl + pointer momentum wake
        const repelStrength = (pointer.mode === 'touch' ? 0.52 : 0.42) * falloff * frameScale;
        const swirlStrength = 0.14 * falloff * frameScale;
        const wakeX = Math.max(-1.6, Math.min(1.6, pointer.vx * 0.08)) * falloff * frameScale;
        const wakeY = Math.max(-1.6, Math.min(1.6, pointer.vy * 0.08)) * falloff * frameScale;

        p.vx += nx * repelStrength - ny * swirlStrength + wakeX;
        p.vy += ny * repelStrength + nx * swirlStrength + wakeY;
        p.boost = Math.max(p.boost, falloff);
      }
    }

    // Clamp max velocity so interactions look smooth rather than chaotic
    const speedSq = p.vx * p.vx + p.vy * p.vy;
    if (speedSq > maxSpeed * maxSpeed) {
      const scale = maxSpeed / Math.sqrt(speedSq);
      p.vx *= scale;
      p.vy *= scale;
    }

    p.x += p.vx * frameScale;
    p.y += p.vy * frameScale - parallaxShift * (0.4 + p.radius * 0.15);

    if (p.x < -margin) p.x = w + margin;
    else if (p.x > w + margin) p.x = -margin;

    if (p.y < -margin) p.y = h + margin;
    else if (p.y > h + margin) p.y = -margin;
  }
}

export function findParticleConnections(
  particles: readonly Particle[],
  maxDistance: number,
  maxPerParticle = 5
): ParticleConnection[] {
  if (maxDistance <= 0 || particles.length < 2) return [];

  const maxDistSq = maxDistance * maxDistance;
  const links: ParticleConnection[] = [];
  const counts = new Uint8Array(particles.length);

  for (let i = 0; i < particles.length; i += 1) {
    if (counts[i] >= maxPerParticle) continue;
    const a = particles[i];

    for (let j = i + 1; j < particles.length; j += 1) {
      if (counts[j] >= maxPerParticle) continue;
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distSq = dx * dx + dy * dy;

      if (distSq <= maxDistSq) {
        const dist = Math.sqrt(distSq);
        const ratio = 1 - dist / maxDistance;
        const boostBonus = (a.boost + b.boost) * 0.16;
        const alpha = Math.min(0.55, ratio * ratio * 0.34 + boostBonus * ratio);
        links.push({ i, j, alpha });
        counts[i] += 1;
        counts[j] += 1;
        if (counts[i] >= maxPerParticle) break;
      }
    }
  }

  return links;
}

export function emitTrailSparks(
  sparks: TrailSpark[],
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  options?: {
    burst?: number;
    maxCount?: number;
    mode?: 'mouse' | 'touch';
    rng?: () => number;
  }
): number {
  const maxCount = options?.maxCount ?? 140;
  if (maxCount <= 0) return 0;

  const rng = options?.rng ?? Math.random;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);

  const spawnCount =
    options?.burst !== undefined
      ? Math.max(1, Math.min(24, Math.round(options.burst)))
      : Math.max(1, Math.min(12, Math.ceil(dist / 9)));

  const driftScale = options?.mode === 'touch' ? 0.05 : 0.035;

  for (let i = 0; i < spawnCount; i += 1) {
    const t = spawnCount === 1 ? 1 : (i + rng() * 0.7) / spawnCount;
    const isBokeh = rng() < 0.42;
    const spreadRadius = isBokeh ? 5 + rng() * 18 : 3 + rng() * 24;
    const spreadAngle = rng() * Math.PI * 2;
    const scatterSpeed = (isBokeh ? 0.22 : 0.35) + rng() * 0.65;
    const velocityAngle = rng() * Math.PI * 2;
    const maxLife = isBokeh ? 0.62 + rng() * 0.48 : 0.45 + rng() * 0.45;

    sparks.push({
      x: fromX + dx * t + Math.cos(spreadAngle) * spreadRadius,
      y: fromY + dy * t + Math.sin(spreadAngle) * spreadRadius,
      vx: Math.cos(velocityAngle) * scatterSpeed + dx * driftScale,
      vy: Math.sin(velocityAngle) * scatterSpeed + dy * driftScale - 0.14,
      radius: isBokeh ? 2.6 + rng() * 3.4 : 0.95 + rng() * 1.35,
      life: maxLife,
      maxLife,
      colorIndex: Math.floor(rng() * TRAIL_PALETTE.length) % TRAIL_PALETTE.length,
      twinklePhase: rng() * Math.PI * 2,
      isBokeh,
    });
  }

  if (sparks.length > maxCount) {
    sparks.splice(0, sparks.length - maxCount);
  }

  return spawnCount;
}

export function stepTrailSparks(
  sparks: TrailSpark[],
  deltaSec: number,
  scrollImpulseY = 0
): void {
  if (sparks.length === 0) return;

  const dt = Math.min(0.05, Math.max(0.004, deltaSec || 0.016));
  const frameScale = dt * 60;
  const drag = Math.pow(0.94, frameScale);
  const scrollShift = Math.max(-18, Math.min(18, scrollImpulseY * 0.22));

  let writeIdx = 0;
  for (let i = 0; i < sparks.length; i += 1) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) continue;

    s.vx *= drag;
    s.vy *= drag;
    s.x += s.vx * frameScale;
    s.y += s.vy * frameScale - scrollShift;
    s.twinklePhase += dt * 7.5;

    sparks[writeIdx] = s;
    writeIdx += 1;
  }

  sparks.length = writeIdx;
}

