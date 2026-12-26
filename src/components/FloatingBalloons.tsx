import { useEffect, useRef } from 'react';

interface FloatingBalloonsProps {
  active: boolean;
  burstKey: number;
  reducedMotion?: boolean;
}

interface BalloonColor {
  base: string;
  highlight: string;
  shade: string;
  ribbon: string;
}

const BALLOON_PALETTE: BalloonColor[] = [
  { base: '#d9a130', highlight: '#fff3c4', shade: '#7d520c', ribbon: 'rgba(255,232,163,0.62)' }, // Champagne Gold
  { base: '#c95c7c', highlight: '#ffd6e2', shade: '#6e233b', ribbon: 'rgba(255,212,226,0.58)' }, // Rose Velvet
  { base: '#e9e1d2', highlight: '#ffffff', shade: '#8d8372', ribbon: 'rgba(255,248,232,0.55)' }, // Pearl Ivory
  { base: '#3d8bc2', highlight: '#d4efff', shade: '#193f63', ribbon: 'rgba(186,228,255,0.55)' }, // Sapphire Silk
  { base: '#8e62c7', highlight: '#ead8ff', shade: '#402169', ribbon: 'rgba(222,200,255,0.55)' }, // Amethyst Pearl
];

interface Balloon {
  x: number;
  y: number;
  rx: number;
  ry: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  tilt: number;
  palette: BalloonColor;
  alpha: number;
  baseX: number;
}

function createBalloon(width: number, height: number, scatterY = false): Balloon {
  const scale = width < 640 ? 0.72 + Math.random() * 0.25 : 0.88 + Math.random() * 0.36;
  const rx = 20 * scale;
  const ry = 25 * scale;
  const baseX = Math.random() * (width - rx * 2) + rx;
  return {
    x: baseX,
    baseX,
    y: scatterY ? Math.random() * height : height + ry + 30 + Math.random() * 140,
    rx,
    ry,
    vy: (0.7 + Math.random() * 0.85) * (width < 640 ? 0.88 : 1.0),
    swayAmp: 12 + Math.random() * 20,
    swayFreq: 0.012 + Math.random() * 0.012,
    swayPhase: Math.random() * Math.PI * 2,
    tilt: (Math.random() - 0.5) * 0.16,
    palette: BALLOON_PALETTE[Math.floor(Math.random() * BALLOON_PALETTE.length)],
    alpha: 0.88 + Math.random() * 0.1,
  };
}

function drawBalloon(ctx: CanvasRenderingContext2D, b: Balloon, frame: number) {
  ctx.save();
  ctx.globalAlpha = b.alpha;
  ctx.translate(b.x, b.y);
  const dynamicTilt = b.tilt + Math.sin(frame * b.swayFreq + b.swayPhase) * 0.06;
  ctx.rotate(dynamicTilt);

  // Subtle curved silk string
  ctx.beginPath();
  ctx.moveTo(0, b.ry + 4);
  const wave = Math.sin(frame * 0.045 + b.swayPhase) * 7;
  ctx.bezierCurveTo(wave, b.ry + 26, -wave * 0.7, b.ry + 48, wave * 0.4, b.ry + 72);
  ctx.strokeStyle = b.palette.ribbon;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Knot at bottom
  ctx.beginPath();
  ctx.moveTo(-3.5, b.ry + 4.5);
  ctx.lineTo(3.5, b.ry + 4.5);
  ctx.lineTo(0, b.ry - 1.5);
  ctx.closePath();
  ctx.fillStyle = b.palette.shade;
  ctx.fill();

  // Metallic balloon body with soft radial highlight
  ctx.beginPath();
  ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(
    -b.rx * 0.34,
    -b.ry * 0.34,
    b.rx * 0.1,
    0,
    0,
    b.ry * 1.12
  );
  grad.addColorStop(0, b.palette.highlight);
  grad.addColorStop(0.32, b.palette.base);
  grad.addColorStop(0.86, b.palette.shade);
  grad.addColorStop(1, 'rgba(10, 8, 16, 0.78)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp subtle rim light on lower-right edge
  ctx.beginPath();
  ctx.ellipse(0, 0, b.rx - 0.6, b.ry - 0.6, 0, 0.2, 1.35);
  ctx.strokeStyle = 'rgba(255, 244, 210, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Glossy curved specular reflection arc
  ctx.beginPath();
  ctx.ellipse(-b.rx * 0.34, -b.ry * 0.32, b.rx * 0.18, b.ry * 0.32, -0.45, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fill();

  ctx.restore();
}

export default function FloatingBalloons({
  active,
  burstKey,
  reducedMotion = false,
}: FloatingBalloonsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const balloonsRef = useRef<Balloon[]>([]);
  const activeRef = useRef(active);
  const reducedMotionRef = useRef(reducedMotion);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  // Spawn an extra celebratory volley when burstKey changes
  useEffect(() => {
    if (burstKey <= 0) return;
    const width = window.innerWidth || 1200;
    const height = window.innerHeight || 800;
    const extraCount = width < 640 ? 7 : 12;
    for (let i = 0; i < extraCount; i += 1) {
      balloonsRef.current.push(createBalloon(width, height, false));
    }
    // Cap total active balloons so the scene stays graceful & airy
    if (balloonsRef.current.length > 32) {
      balloonsRef.current.splice(0, balloonsRef.current.length - 32);
    }
  }, [burstKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let frame = 0;
    let alive = true;

    const render = () => {
      if (!alive) return;
      frame += 1;
      const width = window.innerWidth;
      const height = window.innerHeight;
      ctx.clearRect(0, 0, width, height);

      const list = balloonsRef.current;
      const desired = activeRef.current ? (width < 640 ? 8 : 13) : 0;
      if (list.length < desired && frame % 40 === 0) {
        list.push(createBalloon(width, height, false));
      }

      const speedScale = reducedMotionRef.current ? 0.35 : 1;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const b = list[i];
        b.y -= b.vy * speedScale;
        b.x = b.baseX + Math.sin(frame * b.swayFreq + b.swayPhase) * b.swayAmp;

        if (b.y < -b.ry - 95) {
          if (activeRef.current && list.length <= desired) {
            list[i] = createBalloon(width, height, false);
          } else {
            list.splice(i, 1);
          }
          continue;
        }
        drawBalloon(ctx, b, frame);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[15] pointer-events-none"
      aria-hidden="true"
    />
  );
}
