import { useEffect, useRef } from "react";
import { useReducedMotion } from "./motion";

/*
 * Stadium floodlights seen from the stand: three lamp banks just above the frame, aimed at the pitch, whose
 * light shows as shafts where it crosses the haze. The banks stay off screen, so the light comes from the scene
 * and never sits as a glow around an element. Composited "over": the lit haze adds light and veils what is
 * behind it a little, as real haze does.
 */
const VERTEX = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uTint;
uniform float uIntensity;
uniform float uFade;

// Sine-free hashes (Dave Hoskins): stable on mobile GPUs.
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash11(i), hash11(i + 1.0), f); }
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float haze(vec2 p) { return 0.5 * noise2(p) + 0.3 * noise2(p * 2.1 + 3.7) + 0.2 * noise2(p * 4.3 + 9.1); }

// One lamp bank: a beam with a soft edge, split into shafts by the gaps between lamps, fading with distance.
float beam(vec2 p, vec2 src, vec2 target, float width, float seed) {
  vec2 aim = normalize(target - src);
  vec2 v = p - src;
  float d = length(v);
  vec2 dir = v / d;
  float ang = atan(dir.x * aim.y - dir.y * aim.x, dot(dir, aim));
  float cone = exp(-(ang * ang) / (width * width));
  float shafts = 0.6 * noise1(ang * 26.0 + seed + uTime * 0.04) + 0.4 * noise1(ang * 57.0 + seed * 1.7 - uTime * 0.025);
  // Between the lamps the haze stays dark: the shafts stand apart.
  shafts = smoothstep(0.3, 0.8, shafts);
  // Near the lamps the beams overlap into one; the shafts separate further down.
  float split = smoothstep(0.15, 0.8, d);
  return cone * mix(1.0, 0.1 + 1.5 * shafts, split) * exp(-d * 1.2);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec2 pitch = vec2(0.5 * aspect, 0.1);
  float light = 0.95 * beam(p, vec2(-0.08 * aspect, 1.14), pitch + vec2(-0.05, 0.0), 0.2, 3.1)
              + 0.7 * beam(p, vec2(0.6 * aspect, 1.24), pitch + vec2(0.08, 0.0), 0.15, 7.7)
              + 0.95 * beam(p, vec2(1.1 * aspect, 1.12), pitch + vec2(0.05, 0.0), 0.2, 12.3);
  // The haze drifts and the light breathes with it.
  float h = 0.45 + 0.85 * haze(p * vec2(2.4, 3.2) + vec2(uTime * 0.018, -uTime * 0.011));
  float a = 1.0 - exp(-light * h * uIntensity * 0.9);
  a *= smoothstep(0.0, 1.0, uv.y / max(uFade, 0.0001));
  // Dither against banding in the dark gradients of OLED screens.
  a = clamp(a + (hash12(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.001, a), 0.0, 1.0);
  vec3 lamp = mix(vec3(1.0, 0.98, 0.94), uTint, 0.55);
  // The haze adds the light and veils only part of what is behind it: the photo stays readable between shafts.
  gl_FragColor = vec4(lamp * a, a * 0.6);
}`;

/** Buffer pixels per CSS pixel: the light is soft, the browser's upscaling does not show. */
const SCALE = 0.5;
/** The light moves slowly: 30 frames per second look the same as 60 and cost half. */
const FRAME_MS = 1000 / 30;
/** Time of the still frame drawn when motion is reduced. */
const STILL_TIME = 23;

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [1, 1, 1];
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
}

interface Light { intensity: number; tint: string; fade: number }
/** `resize` reads the size of the canvas: done at every frame, it would lay the page out one more time. */
interface Renderer { resize(): void; draw(time: number): void; release(): void }

function createRenderer(canvas: HTMLCanvasElement, props: { current: Light }): Renderer | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.warn("Lumière du stade indisponible.", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  // One triangle that covers the whole viewport.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u("uRes"), uTime = u("uTime"), uTint = u("uTint"), uIntensity = u("uIntensity"), uFade = u("uFade");

  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  resize();

  return {
    resize,
    draw(time) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, time % 3600);
      gl.uniform3fv(uTint, rgb(props.current.tint));
      gl.uniform1f(uIntensity, Math.max(0, props.current.intensity));
      gl.uniform1f(uFade, props.current.fade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/**
 * Floodlight shafts in the sport's colour, drawn with WebGL over the stadium backdrop. `className` places and
 * sizes the layer (usually absolute, inset 0). A layer that ends in the middle of the screen needs `fade`: the share of
 * its height, from its foot, over which the light dies out. Still when motion is reduced; nothing at all without WebGL.
 */
export function LightRays({ intensity, tint, fade = 0, className }: { intensity: number; tint: string; fade?: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const props = useRef<Light>({ intensity, tint, fade });
  props.current = { intensity, tint, fade };
  const reduced = useReducedMotion();
  const redraw = useRef(() => {});

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // A canvas per mount: its GL context is released on unmount, and a remount never meets a lost context.
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(canvas);
    let renderer = createRenderer(canvas, props);
    let raf = 0;
    let last = -Infinity;
    const start = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      last = now;
      renderer?.draw((now - start) / 1000);
    };
    const run = () => {
      if (!renderer) return;
      if (reduced) renderer.draw(STILL_TIME);
      else raf = requestAnimationFrame(tick);
    };
    redraw.current = () => {
      if (reduced) renderer?.draw(STILL_TIME);
    };
    const resize = new ResizeObserver(() => {
      renderer?.resize();
      // A new size clears the canvas: it is painted again at once.
      renderer?.draw(reduced ? STILL_TIME : (performance.now() - start) / 1000);
    });
    resize.observe(el);
    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      renderer = null;
    };
    const onRestored = () => {
      renderer = createRenderer(canvas, props);
      run();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    run();
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      renderer?.release();
      canvas.remove();
      redraw.current = () => {};
    };
  }, [reduced]);

  useEffect(() => redraw.current(), [intensity, tint, fade]);

  return <div ref={host} className={className} aria-hidden="true" style={{ pointerEvents: "none" }} />;
}
