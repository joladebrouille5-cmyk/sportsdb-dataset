import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useReducedMotion } from "./motion";

interface Flake {
  x: number; y: number; vx: number; vy: number;
  angle: number; spin: number; flip: number; flipRate: number;
  w: number; h: number; color: string; age: number; life: number;
}

/** Pixels per second², in CSS pixels. */
const GRAVITY = 1500;
/** Air drag: the share of speed lost per second; flakes end in a slow fall instead of dropping like stones. */
const DRAG = 2.2;
const MAX_FLAKES = 700;
const MAX_DPR = 2;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** Sizes the canvas buffer to its CSS box; returns the scale from CSS pixels to buffer pixels. */
function fit(canvas: HTMLCanvasElement, density: number): number {
  const dpr = Math.min(window.devicePixelRatio || 1, density);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return dpr;
}

/**
 * Bursts of foil flakes on a canvas the caller places over the scene. `burst(x, y)` takes canvas coordinates in
 * CSS pixels; with `power` 1 flakes fly about a third of a phone screen. Nothing is emitted when motion is
 * reduced, and the animation loop only runs while flakes are in the air. `density` is the most buffer pixels per CSS
 * pixel: over a whole screen where other things move, 1.25 is not seen on pieces that spin, and costs a third as much.
 * `life` is the share of their usual life that the flakes live: shorter, they stay near where they were thrown.
 */
export function useBurst({ density = MAX_DPR, life = 1 }: { density?: number; life?: number } = {}): {
  canvasRef: RefObject<HTMLCanvasElement>;
  burst(x: number, y: number, o: { count: number; colors: string[]; power: number }): void;
} {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const flakes = useRef<Flake[]>([]);
  const raf = useRef(0);
  const last = useRef(0);
  const scale = useRef(1);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const step = useCallback((now: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      flakes.current = [];
      raf.current = 0;
      return;
    }
    const dt = Math.min(0.05, (now - last.current) / 1000);
    last.current = now;
    const dpr = scale.current;
    const drag = Math.exp(-DRAG * dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const alive: Flake[] = [];
    for (const f of flakes.current) {
      f.age += dt;
      if (f.age >= f.life) continue;
      f.vx *= drag;
      f.vy = f.vy * drag + GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.angle += f.spin * dt;
      f.flip += f.flipRate * dt;
      alive.push(f);
      // A flake turning over shows its edge: its height follows the cosine of its flip.
      const cos = Math.cos(f.angle);
      const sin = Math.sin(f.angle);
      const turn = Math.cos(f.flip);
      ctx.globalAlpha = Math.min(1, (f.life - f.age) / (f.life * 0.35));
      ctx.fillStyle = f.color;
      ctx.setTransform(cos * dpr, sin * dpr, -sin * turn * dpr, cos * turn * dpr, f.x * dpr, f.y * dpr);
      ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
    }
    flakes.current = alive;
    raf.current = alive.length > 0 ? requestAnimationFrame(step) : 0;
  }, []);

  const burst = useCallback(
    (x: number, y: number, o: { count: number; colors: string[]; power: number }) => {
      if (!canvasRef.current || reducedRef.current || o.colors.length === 0) return;
      // Here and not at every frame: reading the size of the box lays the page out.
      scale.current = fit(canvasRef.current, density);
      const count = Math.min(Math.max(0, Math.round(o.count)), MAX_FLAKES - flakes.current.length);
      for (let i = 0; i < count; i++) {
        // Thrown all around, more upwards than down, like the contents of a pack that bursts open.
        const a = rand(0, Math.PI * 2);
        const speed = o.power * rand(350, 1150);
        const size = rand(4, 9);
        flakes.current.push({
          x, y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed * 0.8 - o.power * rand(250, 550),
          angle: rand(0, Math.PI * 2),
          spin: rand(-9, 9),
          flip: rand(0, Math.PI * 2),
          flipRate: rand(6, 16),
          w: size,
          h: size * rand(0.35, 0.6),
          color: o.colors[Math.floor(Math.random() * o.colors.length)]!,
          age: 0,
          life: life * rand(1.1, 2.1),
        });
      }
      if (raf.current === 0 && flakes.current.length > 0) {
        last.current = performance.now();
        raf.current = requestAnimationFrame(step);
      }
    },
    [step, density, life],
  );

  return { canvasRef, burst };
}
