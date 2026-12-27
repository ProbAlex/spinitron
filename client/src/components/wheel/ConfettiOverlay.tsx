import { useEffect, useRef } from 'react';
import type { ThemeId } from '../../core/types';
import { THEMES } from '../../core/themes';

export interface ConfettiOverlayProps {
  /** Increment to trigger a celebration burst. 0 disables initial firing. */
  triggerId: number;
  themeId: ThemeId;
  enabled: boolean;
  accentOverride?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  vRot: number;
  wobble: number;
  wobbleSpeed: number;
  color: string;
  shape: 'ribbon' | 'diamond';
  life: number;
  maxLife: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight, theme-harmonized Canvas 2D confetti & sparkle celebration overlay.
 * Completely disabled when `enabled` is false or `prefers-reduced-motion` is active.
 */
export function ConfettiOverlay({
  triggerId,
  themeId,
  enabled,
  accentOverride,
}: ConfettiOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const themeIdRef = useRef<ThemeId>(themeId);
  const accentOverrideRef = useRef<string | undefined>(accentOverride);

  themeIdRef.current = themeId;
  accentOverrideRef.current = accentOverride;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || triggerId <= 0 || prefersReducedMotion()) {
      return;
    }

    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const theme = THEMES[themeIdRef.current] ?? THEMES['fire-red'];
    const palette = theme.palettes['theme-harmony'] ?? [];
    const colors = [
      accentOverrideRef.current ?? theme.cssVars.accent,
      theme.cssVars.metalLight,
      theme.cssVars.metalMid,
      ...(palette.slice(0, 4)),
    ].filter((c): c is string => Boolean(c));

    const originX = width * 0.5;
    const originY = height * 0.34;
    const count = 64;
    const particles: Particle[] = [];

    for (let i = 0; i < count; i++) {
      const spreadAngle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.15;
      const speed = 220 + Math.random() * 340;
      const color = colors[i % colors.length] ?? '#f5d07a';
      particles.push({
        x: originX + (Math.random() - 0.5) * 44,
        y: originY + (Math.random() - 0.5) * 24,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 70,
        size: 4.5 + Math.random() * 5.5,
        aspect: 0.45 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 4 + Math.random() * 5,
        color,
        shape: i % 3 === 0 ? 'diamond' : 'ribbon',
        life: 0,
        maxLife: 1.55 + Math.random() * 0.85,
      });
    }

    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p) continue;
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        alive++;

        // Physics with gentle air resistance & gravity
        p.vx *= Math.pow(0.28, dt);
        p.vy += 640 * dt;
        p.vy *= Math.pow(0.75, dt);
        p.wobble += p.wobbleSpeed * dt;
        p.x += (p.vx + Math.sin(p.wobble) * 32) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;

        const progress = p.life / p.maxLife;
        const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'diamond') {
          const s = p.size * 0.65;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.7, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.7, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          const flutter = 0.35 + 0.65 * Math.abs(Math.cos(p.wobble));
          ctx.fillRect(
            -p.size * 0.5,
            -p.size * p.aspect * flutter * 0.5,
            p.size,
            p.size * p.aspect * flutter,
          );
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
        canvas.width = 0;
        canvas.height = 0;
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [triggerId, enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
    />
  );
}
