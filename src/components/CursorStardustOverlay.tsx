import { useEffect, useRef } from 'react';
import {
  TRAIL_PALETTE,
  computeResponsiveParticleConfig,
  emitTrailSparks,
  stepTrailSparks,
  type TrailSpark,
} from '../utils/particleEngine';

interface CursorStardustOverlayProps {
  enabled?: boolean;
}

export function CursorStardustOverlay({ enabled = true }: CursorStardustOverlayProps) {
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

    let config = computeResponsiveParticleConfig(
      width,
      height,
      Boolean(motionQuery?.matches),
      cores
    );

    const trailSparks: TrailSpark[] = [];
    let hasPrevPointer = false;
    let prevX = 0;
    let prevY = 0;
    let lastBurstMs = 0;
    let lastBurstX = -9999;
    let lastBurstY = -9999;
    let scrollImpulseY = 0;
    let lastScrollY = window.scrollY || 0;
    let rafId = 0;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let lastReportedCount = -1;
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
    };

    const drawTrail = () => {
      ctx.clearRect(0, 0, width, height);
      if (trailSparks.length === 0) return;

      for (let i = 0; i < trailSparks.length; i += 1) {
        const s = trailSparks[i];
        const lifeRatio = Math.max(0, Math.min(1, s.life / s.maxLife));
        const twinkle = 0.78 + 0.22 * Math.sin(s.twinklePhase);
        const fade = Math.pow(lifeRatio, 0.7) * twinkle;
        const color = TRAIL_PALETTE[s.colorIndex];

        if (s.isBokeh) {
          const outerR = s.radius * (1.9 + (1 - lifeRatio) * 0.35);
          const midR = s.radius * (0.95 + 0.2 * lifeRatio);
          const coreR = s.radius * 0.44 * (0.68 + 0.32 * lifeRatio);

          ctx.fillStyle = `rgba(${color.haloRgb}, ${(fade * 0.28).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, outerR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${color.haloRgb}, ${(fade * 0.56).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, midR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${color.coreRgb}, ${(fade * 0.96).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, coreR, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${color.haloRgb}, ${(fade * 0.36).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * 2.1, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${color.coreRgb}, ${(fade * 0.98).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * (0.72 + 0.28 * lifeRatio), 0, Math.PI * 2);
          ctx.fill();
        }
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

      stepTrailSparks(trailSparks, deltaSec, scrollImpulseY);
      scrollImpulseY *= 0.72;

      drawTrail();
      frameCount += 1;
      if (frameCount % 4 === 0 || trailSparks.length === 0) {
        canvas.dataset.frame = String(frameCount);
        if (trailSparks.length !== lastReportedCount) {
          lastReportedCount = trailSparks.length;
          canvas.dataset.trailCount = String(trailSparks.length);
        }
      }

      if (trailSparks.length > 0 && !config.reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const ensureLoopRunning = () => {
      if (
        rafId ||
        isDisposed ||
        config.reducedMotion ||
        document.visibilityState === 'hidden' ||
        trailSparks.length === 0
      ) {
        return;
      }
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const spawnAtPointer = (
      clientX: number,
      clientY: number,
      mode: 'mouse' | 'touch',
      isPress: boolean
    ) => {
      if (config.reducedMotion || config.maxTrailCount <= 0) return;
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
      if (clientX === 0 && clientY === 0 && isPress) return;

      const now = performance.now();

      if (isPress) {
        // Deduplicate mobile touchstart -> pointerdown -> click sequence on the same tap
        const sameSpot = Math.hypot(clientX - lastBurstX, clientY - lastBurstY) < 12;
        if (sameSpot && now - lastBurstMs < 65) {
          return;
        }
        lastBurstMs = now;
        lastBurstX = clientX;
        lastBurstY = clientY;
        emitTrailSparks(trailSparks, clientX, clientY, clientX, clientY, {
          burst: mode === 'touch' ? 12 : 10,
          maxCount: config.maxTrailCount,
          mode,
        });
      } else if (hasPrevPointer) {
        const dist = Math.hypot(clientX - prevX, clientY - prevY);
        if (dist >= 2) {
          emitTrailSparks(trailSparks, prevX, prevY, clientX, clientY, {
            maxCount: config.maxTrailCount,
            mode,
          });
        }
      } else {
        emitTrailSparks(trailSparks, clientX, clientY, clientX, clientY, {
          burst: 5,
          maxCount: config.maxTrailCount,
          mode,
        });
      }

      hasPrevPointer = true;
      prevX = clientX;
      prevY = clientY;
      canvas.dataset.pointerMode = mode;
      lastReportedCount = trailSparks.length;
      canvas.dataset.trailCount = String(trailSparks.length);
      ensureLoopRunning();
    };

    const onPointerMove = (event: PointerEvent) => {
      const mode = event.pointerType === 'touch' ? 'touch' : 'mouse';
      spawnAtPointer(event.clientX, event.clientY, mode, false);
    };

    const onPointerDown = (event: PointerEvent) => {
      const mode = event.pointerType === 'touch' ? 'touch' : 'mouse';
      spawnAtPointer(event.clientX, event.clientY, mode, true);
    };

    const onClick = (event: MouseEvent) => {
      if (event.detail === 0 && event.clientX === 0 && event.clientY === 0) return;
      spawnAtPointer(event.clientX, event.clientY, 'mouse', true);
    };

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0] || event.changedTouches[0];
      if (!touch) return;
      spawnAtPointer(touch.clientX, touch.clientY, 'touch', true);
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0] || event.changedTouches[0];
      if (!touch) return;
      spawnAtPointer(touch.clientX, touch.clientY, 'touch', false);
    };

    const onPointerEnd = () => {
      hasPrevPointer = false;
    };

    const onScroll = () => {
      const currentY = window.scrollY || 0;
      const deltaY = currentY - lastScrollY;
      lastScrollY = currentY;
      scrollImpulseY += deltaY;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        ensureLoopRunning();
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onMotionPrefChange = () => {
      syncCanvasSize();
      if (config.reducedMotion) {
        trailSparks.length = 0;
        ctx.clearRect(0, 0, width, height);
        canvas.dataset.trailCount = '0';
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }
    };

    syncCanvasSize();
    canvas.dataset.active = 'true';
    canvas.dataset.frame = '0';
    canvas.dataset.trailCount = '0';

    const capturePassive: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener('resize', syncCanvasSize, { passive: true });
    window.addEventListener('scroll', onScroll, capturePassive);
    window.addEventListener('pointermove', onPointerMove, capturePassive);
    window.addEventListener('pointerdown', onPointerDown, capturePassive);
    window.addEventListener('click', onClick, capturePassive);
    window.addEventListener('touchstart', onTouchStart, capturePassive);
    window.addEventListener('touchmove', onTouchMove, capturePassive);
    window.addEventListener('touchend', onPointerEnd, capturePassive);
    window.addEventListener('touchcancel', onPointerEnd, capturePassive);
    window.addEventListener('blur', onPointerEnd, { passive: true });
    document.addEventListener('mouseleave', onPointerEnd, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionPrefChange);

    return () => {
      isDisposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('scroll', onScroll, capturePassive);
      window.removeEventListener('pointermove', onPointerMove, capturePassive);
      window.removeEventListener('pointerdown', onPointerDown, capturePassive);
      window.removeEventListener('click', onClick, capturePassive);
      window.removeEventListener('touchstart', onTouchStart, capturePassive);
      window.removeEventListener('touchmove', onTouchMove, capturePassive);
      window.removeEventListener('touchend', onPointerEnd, capturePassive);
      window.removeEventListener('touchcancel', onPointerEnd, capturePassive);
      window.removeEventListener('blur', onPointerEnd);
      document.removeEventListener('mouseleave', onPointerEnd);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionPrefChange);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="cursor-stardust-overlay"
      className="pointer-events-none fixed inset-0 z-[9999] h-full w-full select-none"
    />
  );
}
