import { useEffect, useRef } from 'react';
import {
  PARTICLE_PALETTE,
  computeResponsiveParticleConfig,
  createParticles,
  findParticleConnections,
  resizeParticlesToViewport,
  stepParticles,
  type Particle,
  type ParticleConfig,
  type PointerState,
} from '../utils/particleEngine';

interface ParticleBackgroundProps {
  enabled?: boolean;
}

export function ParticleBackground({ enabled = true }: ParticleBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let width = Math.max(320, window.innerWidth || 1280);
    let height = Math.max(320, window.innerHeight || 720);
    let dpr = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.75 : 2);
    const cores =
      typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;

    let config: ParticleConfig = computeResponsiveParticleConfig(
      width,
      height,
      Boolean(motionQuery?.matches),
      cores
    );
    let particles: Particle[] = createParticles(config.count, width, height);

    const pointer: PointerState = {
      x: width * 0.5,
      y: height * 0.5,
      vx: 0,
      vy: 0,
      active: false,
      lastMoveMs: 0,
      mode: 'none',
    };

    let scrollImpulseY = 0;
    let lastScrollY = window.scrollY || 0;
    let rafId = 0;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let isDisposed = false;

    const syncCanvasSize = () => {
      width = Math.max(320, window.innerWidth || 1280);
      height = Math.max(320, window.innerHeight || 720);
      dpr = Math.min(window.devicePixelRatio || 1, width < 640 ? 1.75 : 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      config = computeResponsiveParticleConfig(
        width,
        height,
        Boolean(motionQuery?.matches),
        cores
      );
      particles = resizeParticlesToViewport(particles, config.count, width, height);
    };

    const drawFrame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      // Draw subtle pointer aura when user moves mouse or touches/swipes screen
      if (pointer.active && !config.reducedMotion) {
        const auraRadius = pointer.mode === 'touch' ? 120 : 145;
        const aura = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          auraRadius
        );
        aura.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
        aura.addColorStop(0.45, 'rgba(139, 92, 246, 0.08)');
        aura.addColorStop(1, 'rgba(139, 92, 246, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw glowing purple/blue connecting lines between nearby particles
      const links = findParticleConnections(particles, config.connectionDistance, 5);
      ctx.lineWidth = width < 640 ? 0.85 : 1;
      for (let k = 0; k < links.length; k += 1) {
        const link = links[k];
        const a = particles[link.i];
        const b = particles[link.j];
        const colorA = PARTICLE_PALETTE[a.colorIndex];
        const colorB = PARTICLE_PALETTE[b.colorIndex];

        const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, `rgba(${colorA.rgb}, ${link.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${colorB.rgb}, ${link.alpha.toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Draw interactive links from active mouse/touch pointer to nearby particles
      if (pointer.active && config.pointerConnectionDistance > 0) {
        const maxDistSq =
          config.pointerConnectionDistance * config.pointerConnectionDistance;
        ctx.lineWidth = 1.05;
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq <= maxDistSq) {
            const ratio = 1 - Math.sqrt(distSq) / config.pointerConnectionDistance;
            const color = PARTICLE_PALETTE[p.colorIndex];
            ctx.strokeStyle = `rgba(${color.rgb}, ${(ratio * 0.42).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }
        }
      }

      // Draw glowing particles (fast two-layer halo + core dot avoids shadowBlur GPU stall)
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const color = PARTICLE_PALETTE[p.colorIndex];
        const pulse = config.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(p.pulsePhase);
        const haloRadius = p.radius * (2.6 + p.boost * 1.4) * pulse;
        const haloAlpha = Math.min(0.42, (0.14 + p.boost * 0.22) * pulse);
        const coreAlpha = Math.min(1, (p.alpha + p.boost * 0.3) * pulse);

        ctx.fillStyle = `rgba(${color.rgb}, ${haloAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${color.rgb}, ${coreAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (1 + p.boost * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }

      // Keep pointer active for a smooth touch/swipe tail before fading naturally
      if (pointer.active && now - pointer.lastMoveMs > (pointer.mode === 'touch' ? 900 : 2400)) {
        pointer.active = false;
        pointer.vx = 0;
        pointer.vy = 0;
        canvas.dataset.pointerActive = 'false';
      }
    };

    const tick = (now: number) => {
      if (isDisposed) return;

      if (document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      const deltaSec = (now - lastFrameTime) / 1000;
      lastFrameTime = now;

      stepParticles(
        particles,
        pointer,
        width,
        height,
        deltaSec,
        scrollImpulseY,
        config
      );
      scrollImpulseY *= 0.72;
      pointer.vx *= 0.84;
      pointer.vy *= 0.84;

      drawFrame(now);
      frameCount += 1;
      if (frameCount % 6 === 0) {
        canvas.dataset.frame = String(frameCount);
      }

      if (!config.reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (rafId || isDisposed || document.visibilityState === 'hidden') return;
      lastFrameTime = performance.now();
      if (config.reducedMotion) {
        drawFrame(lastFrameTime);
        canvas.dataset.frame = '1';
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const updatePointer = (
      clientX: number,
      clientY: number,
      mode: 'mouse' | 'touch'
    ) => {
      const now = performance.now();
      const prevX = pointer.active ? pointer.x : clientX;
      const prevY = pointer.active ? pointer.y : clientY;
      pointer.vx = (clientX - prevX) * 0.65;
      pointer.vy = (clientY - prevY) * 0.65;
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.active = true;
      pointer.lastMoveMs = now;
      pointer.mode = mode;
      canvas.dataset.pointerActive = 'true';
      canvas.dataset.pointerMode = mode;
    };

    const onPointerMove = (event: PointerEvent) => {
      const mode = event.pointerType === 'touch' ? 'touch' : 'mouse';
      updatePointer(event.clientX, event.clientY, mode);
    };

    const onPointerDown = (event: PointerEvent) => {
      const mode = event.pointerType === 'touch' ? 'touch' : 'mouse';
      updatePointer(event.clientX, event.clientY, mode);
    };

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0] || event.changedTouches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, 'touch');
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0] || event.changedTouches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, 'touch');
    };

    const onTouchEnd = () => {
      pointer.lastMoveMs = performance.now();
    };

    const onPointerLeave = () => {
      if (pointer.mode === 'mouse') {
        pointer.active = false;
        pointer.vx = 0;
        pointer.vy = 0;
        canvas.dataset.pointerActive = 'false';
      }
    };

    const onScroll = () => {
      const currentY = window.scrollY || 0;
      const deltaY = currentY - lastScrollY;
      lastScrollY = currentY;
      scrollImpulseY += deltaY;
      if (pointer.active && pointer.mode === 'touch') {
        pointer.lastMoveMs = performance.now();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        startLoop();
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onMotionPrefChange = () => {
      syncCanvasSize();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      startLoop();
    };

    syncCanvasSize();
    canvas.dataset.active = 'true';
    canvas.dataset.pointerActive = 'false';
    canvas.dataset.frame = '0';
    startLoop();

    window.addEventListener('resize', syncCanvasSize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionPrefChange);

    return () => {
      isDisposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('blur', onPointerLeave);
      document.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionPrefChange);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="interactive-particle-bg"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full select-none"
    />
  );
}
