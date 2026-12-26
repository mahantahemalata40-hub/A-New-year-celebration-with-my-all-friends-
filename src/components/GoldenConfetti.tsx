import { useEffect, useRef } from 'react';

interface GoldenConfettiProps {
  triggerKey: number;
}

const CONFETTI_COLORS = [
  '#fff4c4',
  '#f2c85b',
  '#d99f2d',
  '#ff7a98',
  '#7ad6f5',
  '#ffffff',
];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
  swayPhase: number;
}

export default function GoldenConfetti({ triggerKey }: GoldenConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = width < 640 ? 90 : 150;
    const pieces: Piece[] = [];
    for (let i = 0; i < count; i += 1) {
      const fromLeft = i % 2 === 0;
      const originX = fromLeft ? width * 0.12 : width * 0.88;
      const originY = height * 0.72;
      const angle = fromLeft
        ? -Math.PI / 2 + 0.35 + (Math.random() - 0.5) * 0.7
        : -Math.PI / 2 - 0.35 + (Math.random() - 0.5) * 0.7;
      const speed = 7 + Math.random() * 11;
      pieces.push({
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 5 + Math.random() * 6,
        h: 9 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        alpha: 1,
        swayPhase: Math.random() * Math.PI * 2,
      });
    }

    let rafId = 0;
    let alive = true;
    let frame = 0;

    const render = () => {
      if (!alive) return;
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      let activeCount = 0;
      for (let i = 0; i < pieces.length; i += 1) {
        const p = pieces[i];
        p.vy += 0.22;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.x += p.vx + Math.sin(frame * 0.08 + p.swayPhase) * 0.8;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > height * 0.65 && p.vy > 0) {
          p.alpha -= 0.015;
        }
        if (p.alpha <= 0.02 || p.y > height + 40) continue;
        activeCount += 1;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(frame * 0.14 + p.swayPhase));
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (activeCount > 0 && frame < 260) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-30 pointer-events-none"
      aria-hidden="true"
    />
  );
}
