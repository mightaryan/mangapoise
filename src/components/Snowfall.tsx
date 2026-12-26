import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.tsx';

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
}

export const Snowfall: React.FC = () => {
  const { settings } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const enabled = settings.display.snowfall !== false;
  const isLight = settings.display.mode === 'light';

  useEffect(() => {
    if (!enabled) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const makeFlake = (randomY: boolean): Flake => ({
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10,
      r: 1.1 + Math.random() * 2.4,
      speedY: 0.35 + Math.random() * 0.85,
      swayAmp: 0.25 + Math.random() * 0.6,
      swaySpeed: 0.008 + Math.random() * 0.014,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.48,
    });

    const count = Math.min(72, Math.max(36, Math.floor((width * height) / 22000)));
    const flakes: Flake[] = Array.from({ length: count }, () => makeFlake(true));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });

    let tick = 0;
    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY;
        f.x += Math.sin(tick * f.swaySpeed + f.phase) * f.swayAmp;

        if (f.y > height + 8) {
          flakes[i] = makeFlake(false);
          continue;
        }
        if (f.x > width + 8) f.x = -6;
        else if (f.x < -8) f.x = width + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? `rgba(100, 116, 139, ${f.alpha * 0.55})`
          : `rgba(241, 245, 255, ${f.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [enabled, isLight]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[25] h-full w-full"
    />
  );
};
