import { useEffect, useRef } from "react";
import { reducedMotion } from "./labels";

/** Lightweight particle canvas: rising sparks (Épique) or golden stars (Mythique) or a one-shot burst. */
export function Sparks({ kind, className = "" }: { kind: "epic" | "mythic" | "burst-epic" | "burst-mythic" | "burst-rare"; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (reducedMotion()) return; // no particles when the system asks for less motion
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      cv.width = cv.clientWidth * dpr;
      cv.height = cv.clientHeight * dpr;
    };
    resize();
    const burst = kind.startsWith("burst");
    const palette =
      kind.includes("epic") ? ["#e9c8ff", "#b57bff", "#ffffff", "#8a4dff"] : kind.includes("mythic") ? ["#fff3b0", "#ffd36e", "#ffffff", "#ffb3e6", "#a8f0ff"] : ["#fff3b0", "#ffd36e", "#ffffff"];
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: string; star: boolean };
    const ps: P[] = [];
    const W = () => cv.width, H = () => cv.height;
    const spawn = () => {
      if (burst) {
        const a = Math.random() * Math.PI * 2, sp = (2 + Math.random() * 9) * dpr;
        ps.push({ x: W() / 2, y: H() / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 50 + Math.random() * 50, r: (1 + Math.random() * 3) * dpr, c: palette[(Math.random() * palette.length) | 0], star: Math.random() < 0.35 });
      } else {
        ps.push({ x: Math.random() * W(), y: H() * (0.55 + Math.random() * 0.45), vx: (Math.random() - 0.5) * 0.3 * dpr, vy: -(0.3 + Math.random() * 0.9) * dpr, life: 0, max: 80 + Math.random() * 90, r: (0.6 + Math.random() * 1.8) * dpr, c: palette[(Math.random() * palette.length) | 0], star: kind === "mythic" && Math.random() < 0.3 });
      }
    };
    if (burst) for (let i = 0; i < 160; i++) spawn();
    let raf = 0, frames = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      frames++;
      if (!burst && ps.length < 38 && frames % 3 === 0) spawn();
      ctx.clearRect(0, 0, W(), H());
      ctx.globalCompositeOperation = "lighter";
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        if (burst) { p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.06 * dpr; }
        const a = Math.max(0, 1 - p.life / p.max) * (burst ? 1 : Math.min(1, p.life / 15));
        if (a <= 0) { ps.splice(i, 1); continue; }
        ctx.globalAlpha = a;
        ctx.fillStyle = p.c;
        ctx.shadowColor = p.c;
        ctx.shadowBlur = 8 * dpr;
        if (p.star) {
          const r = p.r * 2.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r * 0.25, p.y - r * 0.25); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x + r * 0.25, p.y + r * 0.25);
          ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r * 0.25, p.y + r * 0.25); ctx.lineTo(p.x - r, p.y); ctx.lineTo(p.x - r * 0.25, p.y - r * 0.25);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (burst && !ps.length) cancelAnimationFrame(raf);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [kind]);
  return <canvas ref={ref} className={`sparks ${className}`} />;
}
