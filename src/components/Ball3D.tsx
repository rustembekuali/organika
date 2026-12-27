import React, { useEffect, useMemo, useRef, useState } from 'react';
import data from '../data/generated/mol3d.json';
import { SUB } from '../data/substances';
import { plainFormula, shortName } from '../lib/format';
import { useProgress } from '../lib/store';
import { Icon } from './ui';

/**
 * Шар-өзек үлгілері: айналып тұратын молекула (Mol3D) және атомдары қайта топтасатын реакция (Reaction3D).
 * WebGL емес, 2D canvas: бір бетте ондаған молекула қатар тұра алады. Пішіндері RDKit-пен есептелген (scripts/gen_mol3d.py).
 */
interface Mol { e: string[]; p: number[][]; b: [number, number, number][]; hw: number; hh: number; long: boolean }
const RAW = data.mols as Record<string, { e: string; p: number[]; b: number[] }>;
const RX = data.rx as Record<string, { l: string[]; r: string[]; m: number[] }>;
export const hasRx3D = (rid: string) => !!RX[rid];

const COLOR: Record<string, string> = {
  C: '#596274', H: '#eef2f7', O: '#ee4461', N: '#4b80f0', Cl: '#45bd68', Br: '#c0623a', I: '#9560d6', F: '#93dc72', S: '#f0c33c',
  Na: '#a07be0', K: '#8f63d2', Ca: '#5fbf9b', Cu: '#d98a4b', Ag: '#b9c3d1',
};
const R: Record<string, number> = { H: 0.3, C: 0.44, O: 0.42, N: 0.42, F: 0.38, Cl: 0.54, Br: 0.6, S: 0.54, Na: 0.58, K: 0.66, Ca: 0.62, Cu: 0.56, Ag: 0.6 };
const rad = (e: string) => R[e] ?? 0.5;

const cache: Record<string, Mol> = {};
function mol(id: string): Mol {
  if (cache[id]) return cache[id];
  const r = RAW[id];
  const e = r.e.split(' ');
  const p = e.map((_, i) => r.p.slice(i * 3, i * 3 + 3));
  const b: Mol['b'] = [];
  for (let i = 0; i < r.b.length; i += 3) b.push([r.b[i], r.b[i + 1], r.b[i + 2]]);
  const x = Math.max(...p.map((q, i) => Math.abs(q[0]) + rad(e[i])));
  const y = Math.max(...p.map((q, i) => Math.hypot(q[1], q[2]) + rad(e[i])));
  const long = x > y * 1.5;
  const full = Math.max(...p.map((q, i) => Math.hypot(q[0], q[1], q[2]) + rad(e[i])));
  // ұзын тізбек өз осінен домалайды, шағын молекула жан-жағына айналады
  return (cache[id] = { e, p, b, long, hw: long ? x : full, hh: long ? y + x * 0.16 : full });
}

type V3 = [number, number, number];
function rot(p: number[], ax: number, ay: number): V3 {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  const y1 = p[1] * cx - p[2] * sx, z1 = p[1] * sx + p[2] * cx;
  return [p[0] * cy + z1 * sy, y1, -p[0] * sy + z1 * cy];
}
const spin = (m: Mol, t: number, k: number): [number, number] =>
  m.long ? [t * 0.9 + k, Math.sin(t * 0.55 + k) * 0.38] : [Math.sin(t * 0.5 + k) * 0.45, t * 0.8 + k * 1.7];

const sprites: Record<string, HTMLCanvasElement> = {};
function sprite(e: string) {
  if (sprites[e]) return sprites[e];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const base = COLOR[e] ?? '#8b95a7';
  const g = x.createRadialGradient(44, 38, 4, 62, 62, 64);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, mix(base, '#ffffff', 0.55)); g.addColorStop(0.55, base); g.addColorStop(1, mix(base, '#0b1020', 0.55));
  x.fillStyle = g;
  x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  return (sprites[e] = c);
}
function mix(a: string, b: string, k: number) {
  const h = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(h(a, i) * (1 - k) + h(b, i) * k).toString(16).padStart(2, '0')).join('');
}

interface DAtom { e: string; x: number; y: number; z: number }
interface DBond { i: number; j: number; o: number; a: number; c?: string }

/** Атомдар мен байланыстарды тереңдігі бойынша салу; координаттар ангстреммен, k — пиксель/Å */
function draw(ctx: CanvasRenderingContext2D, at: DAtom[], bonds: DBond[], k: number, cx: number, cy: number) {
  const items: { z: number; f: () => void }[] = [];
  const persp = (z: number) => 1 + z * 0.03;
  for (const a of at) {
    const s = persp(a.z), r = rad(a.e) * k * s, x = cx + a.x * k * s, y = cy + a.y * k * s;
    items.push({ z: a.z, f: () => {
      ctx.drawImage(sprite(a.e), x - r, y - r, r * 2, r * 2);
      if (r > 9 && a.e !== 'H') {
        ctx.fillStyle = 'rgba(255,255,255,.95)';
        ctx.font = `700 ${Math.round(r * 0.95)}px Manrope, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.e, x, y + r * 0.04);
      }
    } });
  }
  for (const b of bonds) {
    if (b.a < 0.02 || !b.o) continue;
    const A = at[b.i], B = at[b.j];
    // байланыс атомның бетінен басталады — әйтпесе алдыңғы атомның үстінен сызық өтіп кетеді
    const L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) || 1, ta = Math.min(0.45, (rad(A.e) * 0.82) / L), tb = Math.min(0.45, (rad(B.e) * 0.82) / L);
    const on = (f: number) => ({ x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, z: A.z + (B.z - A.z) * f });
    const p = on(ta), q = on(1 - tb);
    const sp = persp(p.z), sq = persp(q.z);
    const x1 = cx + p.x * k * sp, y1 = cy + p.y * k * sp, x2 = cx + q.x * k * sq, y2 = cy + q.y * k * sq;
    const d = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / d, ny = (x2 - x1) / d;
    const w = k * (b.o > 1 ? 0.11 : 0.17), gap = k * 0.15;
    items.push({ z: (p.z + q.z) / 2, f: () => {
      ctx.globalAlpha *= b.a;
      ctx.lineCap = 'butt';
      for (const o of b.o === 1 ? [0] : b.o === 2 ? [-gap, gap] : [-gap * 1.5, 0, gap * 1.5]) {
        const line = (dx: number, c: string, lw: number) => {
          ctx.strokeStyle = c; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(x1 + nx * (o + dx), y1 + ny * (o + dx)); ctx.lineTo(x2 + nx * (o + dx), y2 + ny * (o + dx)); ctx.stroke();
        };
        if (b.c) line(0, b.c + '55', w * 2.6);
        line(0, b.c ?? '#7f8a9d', w);
        line(-w * 0.18, 'rgba(255,255,255,.45)', w * 0.35);
      }
      ctx.globalAlpha /= b.a;
    } });
  }
  items.sort((a, b) => a.z - b.z).forEach((i) => i.f());
}

function useReduce() {
  const p = useProgress();
  return p.motion === 'reduce' || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Canvas өлшемі, экранда көрінуі және кадр циклі. frame(ctx, w, h, dt) қайтарған мән ескерілмейді */
function useStage(ref: React.RefObject<HTMLCanvasElement>, frame: (c: CanvasRenderingContext2D, w: number, h: number, dt: number) => void, run: boolean, deps: unknown[]) {
  const fn = useRef(frame);
  fn.current = frame;
  const redraw = useRef(() => {});
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d')!;
    let raf = 0, last = 0, seen = false, w = 0, h = 0;
    const paint = (dt: number) => {
      if (!w || !h) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height);
      const d = el.width / w; ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalAlpha = 1;
      fn.current(ctx, w, h, dt);
    };
    redraw.current = () => paint(0);
    const loop = (now: number) => { raf = requestAnimationFrame(loop); paint(last ? Math.min(0.05, (now - last) / 1000) : 0); last = now; };
    const update = () => { cancelAnimationFrame(raf); last = 0; if (seen && run) raf = requestAnimationFrame(loop); };
    const size = () => {
      const r = Math.min(devicePixelRatio || 1, 2);
      w = el.clientWidth; h = el.clientHeight;
      el.width = Math.round(w * r); el.height = Math.round(h * r);
      paint(0);
    };
    const ro = new ResizeObserver(size); ro.observe(el);
    const io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; update(); }); io.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [run, ...deps]);
  return redraw;
}

/** Айналып тұратын молекула. Сүйреп айналдыруға болады (interactive) */
export function Mol3D({ id, interactive, still, className }: { id: string; interactive?: boolean; still?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReduce();
  const st = useRef({ t: 0.6, dx: 0, dy: 0, vx: 0, drag: null as null | { x: number; y: number } });
  const m = mol(id);
  const redraw = useStage(ref, (ctx, w, h, dt) => {
    const s = st.current;
    if (!s.drag) { s.t += dt; s.dy += s.vx * dt; s.vx *= Math.pow(0.12, dt); }
    const [ax, ay] = spin(m, s.t, 0);
    const k = Math.min(w / (m.hw * 2.12), h / (m.hh * 2.12), 105);
    const at = m.p.map((p, i) => { const [x, y, z] = rot(rot(p, ax, ay), s.dx, s.dy); return { e: m.e[i], x, y, z }; });
    draw(ctx, at, m.b.map(([i, j, o]) => ({ i, j, o, a: 1 })), k, w / 2, h / 2);
  }, !reduce && !still, [id]);
  const s = st.current;
  return (
    <canvas ref={ref} className={'ball3d ' + (interactive ? 'grab ' : '') + (className ?? '')} role="img" aria-label={`${SUB[id]?.name ?? 'Молекула'}: үш өлшемді үлгісі`}
      onPointerDown={interactive ? (e) => { s.drag = { x: e.clientX, y: e.clientY }; s.vx = 0; e.currentTarget.setPointerCapture(e.pointerId); } : undefined}
      onPointerMove={interactive ? (e) => {
        if (!s.drag) return;
        const dx = e.clientX - s.drag.x, dy = e.clientY - s.drag.y;
        s.dy += dx * 0.012; s.dx = Math.max(-1.4, Math.min(1.4, s.dx - dy * 0.012)); s.vx = dx * 0.5;
        s.drag = { x: e.clientX, y: e.clientY };
        redraw.current();
      } : undefined}
      onPointerUp={interactive ? () => { s.drag = null; } : undefined} onPointerCancel={interactive ? () => { s.drag = null; } : undefined} />
  );
}

// ───────── Реакция
interface Place { id: string; x: number; y: number }
/** Молекулаларды қатарларға орналастыру: берілген ауданға ең ірі болып сыятын нұсқа */
function layout(ids: string[], w: number, h: number) {
  const GAP = 1.1, LABEL = 1.5;
  let best = { k: 0, at: [] as Place[] };
  for (let rows = 1; rows <= Math.min(4, ids.length); rows++) {
    const per = Math.ceil(ids.length / rows);
    const lines: string[][] = [];
    for (let i = 0; i < ids.length; i += per) lines.push(ids.slice(i, i + per));
    const lw = lines.map((l) => l.reduce((s, id) => s + mol(id).hw * 2, 0) + GAP * (l.length - 1));
    const lh = lines.map((l) => Math.max(...l.map((id) => mol(id).hh * 2)) + LABEL);
    const H = lh.reduce((a, b) => a + b, 0);
    const k = Math.min(w / Math.max(...lw), h / H, 58);
    if (k <= best.k * 1.08) continue;
    const at: Place[] = [];
    let y = -H / 2;
    lines.forEach((l, r) => {
      let x = -lw[r] / 2;
      for (const id of l) { const m = mol(id); at.push({ id, x: x + m.hw, y: y + (lh[r] - LABEL) / 2 }); x += m.hw * 2 + GAP; }
      y += lh[r];
    });
    best = { k, at };
  }
  return best;
}
const T = { meet: 2, morph: 3, part: 5, hold: 6, end: 9.5 };
const ease = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
const PHASES = ['Бастапқы заттар', 'Молекулалар соқтығысады', 'Байланыстар үзіліп, жаңасы түзіледі', 'Өнімдер'];
const phaseAt = (t: number) => (t < T.meet ? 0 : t < T.morph ? 1 : t < T.part ? 2 : 3);

export function Reaction3D({ rid }: { rid: string }) {
  const r = RX[rid];
  const ref = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLInputElement>(null);
  const reduce = useReduce();
  const [play, setPlay] = useState(!reduce);
  const [phase, setPhase] = useState(0);
  const st = useRef({ t: 0, spin: 0 });
  const g = useMemo(() => {
    const flat = (ids: string[]) => {
      const e: string[] = [], who: [number, number][] = [], b = new Map<string, number>();
      ids.forEach((id, mi) => { const m = mol(id), o = e.length; m.e.forEach((x, i) => { e.push(x); who.push([mi, i]); }); m.b.forEach(([i, j, k]) => b.set([i + o, j + o].sort((p, q) => p - q).join(':'), k)); });
      return { e, who, b };
    };
    const A = flat(r.l), B = flat(r.r);
    const inv: number[] = []; r.m.forEach((j, i) => { inv[j] = i; });
    // өнім байланыстарын реагент атомдарының нөмірімен жазу
    const bB = new Map([...B.b].map(([k, o]) => { const [i, j] = k.split(':').map((x) => inv[+x]); return [[i, j].sort((p, q) => p - q).join(':'), o] as const; }));
    const bonds = [...new Set([...A.b.keys(), ...bB.keys()])].map((k) => { const [i, j] = k.split(':').map(Number); return { i, j, a: A.b.get(k) ?? 0, b: bB.get(k) ?? 0, inA: A.b.has(k), inB: bB.has(k) }; });
    return { A, B, bonds };
  }, [rid]);
  useEffect(() => { st.current = { t: 0, spin: 0 }; setPhase(0); setPlay(!reduce); }, [rid, reduce]);

  const redraw = useStage(ref, (ctx, w, h, dt) => {
    const s = st.current;
    s.t += dt; s.spin += dt * (1 + 1.6 * ease((s.t - T.meet) / 0.8) * (1 - ease((s.t - T.part) / 0.8)));
    if (s.t > T.end) s.t = 0;
    const t = s.t;
    if (bar.current && dt) bar.current.value = String(t);
    const ph = phaseAt(t);
    if (ph !== phase) setPhase(ph);
    const P = layout(r.l, w - 24, h - 20), Q = layout(r.r, w - 24, h - 20);
    const near = ease((t - T.meet) / (T.morph - T.meet)), mo = ease((t - T.morph) / (T.part - T.morph)), far = ease((t - T.part) / (T.hold - T.part));
    const pull = 1 - 0.42 * near, push = 0.58 + 0.42 * far;
    const k = P.k + (Q.k - P.k) * mo;
    const world = (pl: Place[], [mi, ai]: [number, number], f: number, side: number): V3 => {
      const m = mol(pl[mi].id), [ax, ay] = spin(m, s.spin, mi + side);
      const v = rot(m.p[ai], ax, ay), bob = Math.sin(s.spin * 1.3 + mi * 2) * 0.12;
      return [v[0] + pl[mi].x * f, v[1] + pl[mi].y * f + bob, v[2]];
    };
    const swirl = Math.sin(Math.PI * mo);
    const at: DAtom[] = g.A.e.map((e, i) => {
      if (mo <= 0) { const v = world(P.at, g.A.who[i], pull, 0); return { e, x: v[0], y: v[1], z: v[2] }; }
      const b = world(Q.at, g.B.who[r.m[i]], push, 0.5);
      if (mo >= 1) return { e, x: b[0], y: b[1], z: b[2] };
      const a = world(P.at, g.A.who[i], pull, 0);
      const x = a[0] + (b[0] - a[0]) * mo, y = a[1] + (b[1] - a[1]) * mo, z = a[2] + (b[2] - a[2]) * mo;
      const an = swirl * 0.9; // жалпы құйын: атомдар түзу емес, иіліп барады
      return { e, x: x * Math.cos(an) - z * Math.sin(an) * 0.6, y: y - swirl * 0.25 * Math.sin(i * 2.4), z: z * Math.cos(an) + x * Math.sin(an) * 0.6 };
    });
    // соқтығысу жарқылы
    const flash = Math.max(0, 1 - Math.abs(t - T.morph - 0.25) / 0.55);
    if (flash > 0) {
      const rr = Math.min(w, h) * (0.25 + 0.3 * flash), gr = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, rr);
      gr.addColorStop(0, `rgba(255,205,90,${0.5 * flash})`); gr.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    }
    const warn = ease((t - T.meet) / 0.5), glow = 1 - ease((t - T.hold - 0.8) / 1.2);
    draw(ctx, at, g.bonds.map((b) => {
      if (b.inA && b.inB) { const ch = b.a !== b.b; return { i: b.i, j: b.j, o: mo < 0.5 ? b.a : b.b, a: 1, c: ch && ((mo < 0.5 && warn > 0.4) || (mo >= 0.5 && glow > 0.05)) ? (mo < 0.5 ? '#f2a92c' : '#27c07a') : undefined }; }
      if (b.inA) return { i: b.i, j: b.j, o: b.a, a: 1 - ease(mo * 2.6), c: warn > 0.4 ? '#f2a92c' : undefined };
      return { i: b.i, j: b.j, o: b.b, a: ease((mo - 0.62) * 2.7), c: glow > 0.05 ? '#27c07a' : undefined };
    }), k, w / 2, h / 2);
    // атаулары
    const label = (pl: Place[], kk: number, op: number) => {
      if (op < 0.02) return;
      ctx.globalAlpha = op; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const css = getComputedStyle(ref.current!);
      pl.forEach((p) => {
        const m = mol(p.id), x = w / 2 + p.x * kk, y = h / 2 + (p.y + m.hh) * kk + 13;
        ctx.fillStyle = css.color; ctx.font = '700 13px Manrope, sans-serif';
        ctx.fillText(m.hw * 2 * kk > 62 ? shortName(p.id) : plainFormula(SUB[p.id].cf), x, y);
      });
      ctx.globalAlpha = 1;
    };
    label(P.at, P.k, 1 - ease((t - T.meet) / 0.4));
    label(Q.at, Q.k, ease((t - T.hold + 0.3) / 0.5));
  }, play, [rid]);

  const seek = (t: number) => { st.current.t = t; if (bar.current) bar.current.value = String(t); setPhase(phaseAt(t)); redraw.current(); };
  return (
    <div className="rx3d">
      <div className={'rx3d-cap ph' + phase} aria-live="off"><span>{phase + 1}/4</span>{PHASES[phase]}</div>
      <canvas ref={ref} role="img" aria-label={`Реакцияның үш өлшемді анимациясы: ${r.l.map(shortName).join(' + ')} → ${r.r.map(shortName).join(' + ')}`} />
      <div className="rx3d-ctl">
        <button className="btn sm" onClick={() => setPlay(!play)}><Icon n={play ? 'pause' : 'play'} size={16} />{play ? 'Тоқтату' : 'Ойнату'}</button>
        <input ref={bar} type="range" min={0} max={T.end} step={0.05} defaultValue={0} aria-label="Анимация уақыты" onChange={(e) => { setPlay(false); seek(+e.target.value); }} />
        <button className="btn ghost sm" onClick={() => { seek(0); setPlay(true); }}>Басынан</button>
      </div>
      <div className="rx3d-legend"><span className="brk">үзілетін байланыс</span><span className="frm">түзілген байланыс</span><span className="muted">Сызбалық көрсетілім: нақты реакция сатылап жүруі мүмкін.</span></div>
    </div>
  );
}
