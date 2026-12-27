"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GLOBAL, createSim, settle, step, type Sim, type SimNode } from "@/lib/force";
import { normalizeTerm } from "@/lib/text";
import type { Link as WordLink } from "@/lib/types";
import type { Term } from "./WordGraph";

const radiusOf = (n: SimNode) => 4 + 1.6 * Math.sqrt(n.degree);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const GLIDE_MS = 600;
// Distance from the eye to the middle of the cloud, in graph units: smaller means stronger perspective.
const FOCAL = 900;
// About one turn a minute.
const SPIN = 0.0018;
const TURN = 0.006;

/** How the cloud is turned, how close it is, and the point it turns around. */
type View = { yaw: number; pitch: number; zoom: number; cx: number; cy: number; cz: number };
type Placed = { node: SimNode; x: number; y: number; depth: number; scale: number; front: number };

/**
 * Every word as a dot in a slowly turning 3D cloud. Linked words pull into clusters, opposites
 * settle a little further off, unlinked words drift to the outside. Nearer words are larger and
 * stronger. Drawn on a canvas so hundreds of words stay smooth.
 */
export function AllWordsGraph({ terms, links }: { terms: Term[]; links: WordLink[] }) {
  const info = useMemo(() => new Map(terms.map((t) => [t.id, t])), [terms]);
  const termOf = useMemo(() => new Map(terms.map((t) => [t.id, t.term])), [terms]);
  const [onlyLinked, setOnlyLinked] = useState(false);
  const linkedIds = useMemo(() => new Set(links.flatMap((l) => [l.a, l.b])), [links]);
  const ids = useMemo(() => new Set(terms.map((t) => t.id).filter((id) => !onlyLinked || linkedIds.has(id))), [terms, onlyLinked, linkedIds]);

  const sim = useRef<Sim>(undefined);
  sim.current = useMemo(() => createSim("", ids, links, termOf, sim.current, 3), [ids, links, termOf]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ yaw: 0, pitch: -0.25, zoom: 0.5, cx: 0, cy: 0, cz: 0 });
  const fitted = useRef(false);
  const [selected, setSelected] = useState<string>();
  const selectedRef = useRef<string>(undefined);
  selectedRef.current = selected;
  const hover = useRef<string>(undefined);
  // The box with a word's meaning: open while the pointer is on the word or in the box itself.
  const [peek, setPeek] = useState<string>();
  const peekRef = useRef<string>(undefined);
  peekRef.current = peek;
  const peekBox = useRef<HTMLDivElement>(null);
  const inBox = useRef(false);
  // On touch screens, with no hover, the selected word keeps its box open.
  const [touchOnly, setTouchOnly] = useState(false);
  const touchRef = useRef(false);
  touchRef.current = touchOnly;
  const closing = useRef(0);
  const inside = useRef(false);
  const [search, setSearch] = useState("");
  const frame = useRef(0);
  // The highlighted word fades in and out rather than switching at once.
  const fade = useRef({ value: 0, target: 0, id: undefined as string | undefined });
  // The cloud turns smoothly to a searched-for word.
  const glide = useRef<{ from: View; to: View; start: number } | undefined>(undefined);
  const looping = useRef(false);
  const settling = useRef(false);
  const still = useRef(false);
  const placed = useRef<Placed[]>([]);
  const colors = useRef({ plum: "#572952", counter: "#2f5d8a", ink: "#211b2a", faint: "#958e9f", paper: "#f7f5f8" });

  // --- Projection -----------------------------------------------------------

  /** Where each word lands on screen for the current view, nearest last. */
  function project(width: number, height: number) {
    const { yaw, pitch, zoom, cx, cy: centerY, cz } = view.current;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const nodes = sim.current!.nodes;
    const reach = Math.max(1, ...nodes.map((n) => Math.hypot(n.x - cx, n.y - centerY, n.z - cz)));
    const out: Placed[] = nodes.map((node) => {
      const [x, y, z] = [node.x - cx, node.y - centerY, node.z - cz];
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const scale = (zoom * FOCAL) / Math.max(FOCAL * 0.2, FOCAL + z2);
      return { node, x: width / 2 + x1 * scale, y: height / 2 + y2 * scale, depth: z2, scale, front: clamp(0.5 - z2 / (2 * reach), 0, 1) };
    });
    return out.sort((a, b) => b.depth - a.depth);
  }

  /** Turns a movement on screen into a movement in the cloud, at the word's depth. */
  function unproject(dx: number, dy: number, scale: number) {
    const { yaw, pitch } = view.current;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const [x1, y2] = [dx / scale, dy / scale];
    const y = y2 * cp;
    const z1 = -y2 * sp;
    return { x: x1 * cy + z1 * sy, y, z: -x1 * sy + z1 * cy };
  }

  // --- Drawing --------------------------------------------------------------

  function draw() {
    const el = canvas.current;
    if (!el) return;
    const ratio = window.devicePixelRatio || 1;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (el.width !== width * ratio) [el.width, el.height] = [width * ratio, height * ratio];
    const ctx = el.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const c = colors.current;
    const edges = sim.current!.edges;
    const list = project(width, height);
    placed.current = list;
    // The meaning box sits above its word (below if there is no room) and follows it as the cloud moves.
    const box = peekBox.current;
    const shownId = peekRef.current ?? (touchRef.current ? selectedRef.current : undefined);
    const peekAt = shownId ? list.find((q) => q.node.id === shownId) : undefined;
    if (box && peekAt) {
      const gap = radiusOf(peekAt.node) * Math.sqrt(peekAt.scale) * 1.7 + 6;
      const [w, h] = [box.offsetWidth, box.offsetHeight];
      const x = clamp(peekAt.x - w / 2, 8, Math.max(8, width - w - 8));
      const y = peekAt.y - gap - h >= 8 ? peekAt.y - gap - h : Math.min(peekAt.y + gap + 18, height - h - 8);
      box.style.transform = `translate(${x}px, ${y}px)`;
      box.style.visibility = "visible";
    } else if (box) box.style.visibility = "hidden";
    const at = new Map(list.map((p) => [p.node.id, p]));

    const f = fade.current.value;
    const focus = f > 0.001 ? fade.current.id : undefined;
    // A word stays enlarged while the pointer is in its box.
    const hovered = hover.current ?? (inBox.current ? peekRef.current : undefined);
    const near = new Set<string>();
    if (focus) {
      near.add(focus);
      for (const e of edges) {
        if (e.source.id === focus) near.add(e.target.id);
        if (e.target.id === focus) near.add(e.source.id);
      }
    }
    const sizeOf = (p: Placed) => radiusOf(p.node) * Math.sqrt(p.scale) * (p.node.id === hovered ? 1.7 : 1);

    for (const e of edges) {
      const a = at.get(e.source.id)!;
      const b = at.get(e.target.id)!;
      const lit = focus && (e.source.id === focus || e.target.id === focus);
      const depth = mix(0.25, 1, (a.front + b.front) / 2);
      ctx.globalAlpha = (focus ? mix(0.4, lit ? 1 : 0.08, f) : 0.4) * (lit ? 1 : depth);
      ctx.strokeStyle = e.kind === "similar" ? c.plum : c.counter;
      ctx.lineWidth = lit ? 2 : 1;
      ctx.setLineDash(e.kind === "opposite" ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Far words first, so nearer ones sit on top.
    for (const p of list) {
      const n = p.node;
      const depth = mix(0.22, 1, p.front);
      ctx.globalAlpha = (focus && !near.has(n.id) ? mix(1, 0.12, f) : 1) * (near.has(n.id) && focus ? 1 : depth);
      ctx.fillStyle = n.degree ? c.plum : c.faint;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sizeOf(p), 0, Math.PI * 2);
      ctx.fill();
      if (n.id === focus) {
        ctx.strokeStyle = c.plum;
        ctx.globalAlpha = 0.35 * f;
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }

    // Names: the hovered word, the highlighted words, then busy words towards the front, nearest first.
    // The highlighted ones always get a name; any other that would overlap one already drawn is left out.
    ctx.font = `14px ${getComputedStyle(el).getPropertyValue("--font-serif") || "serif"}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineWidth = 4;
    ctx.strokeStyle = c.paper;
    const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const rank = (p: Placed) => (p.node.id === hovered ? 3 : near.has(p.node.id) ? 2 : 0) + p.front;
    for (const p of [...list].sort((a, b) => rank(b) - rank(a))) {
      const n = p.node;
      const usual = p.front > 0.45 && (n.degree >= 4 || (p.scale > 0.9 && n.degree >= 2) || p.scale > 1.6);
      const alpha = n.id === hovered ? 1 : near.has(n.id) ? (usual ? 1 : f) : usual ? (focus ? mix(1, 0.12, f) : 1) * mix(0.5, 1, p.front) : 0;
      if (alpha < 0.05) continue;
      // A little room around each name, so neighbouring names don't touch.
      const half = ctx.measureText(n.term).width / 2 + 8;
      const boxAt = (top: number) => ({ x1: p.x - half, y1: top - 4, x2: p.x + half, y2: top + 20 });
      const hits = (box: ReturnType<typeof boxAt>) => boxes.some((b) => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1);
      let y = p.y + sizeOf(p) + 3;
      // The hovered word and the highlighted ones are always named: their names move to a free spot,
      // first above the dot, then further down. Other names are simply left out when crowded.
      if (n.id === hovered || near.has(n.id)) {
        const spots = [y, p.y - sizeOf(p) - 21, y + 20, y - 46, y + 40];
        y = spots.find((top) => !hits(boxAt(top))) ?? y;
      } else if (hits(boxAt(y))) continue;
      const box = boxAt(y);
      boxes.push(box);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = n.id === hovered ? c.plum : c.ink;
      ctx.strokeText(n.term, p.x, y);
      ctx.fillText(n.term, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  /** The zoom at which the whole cloud fits. */
  function fitZoom() {
    const el = canvas.current;
    const nodes = sim.current!.nodes;
    if (!el || !nodes.length) return view.current.zoom;
    // Fit most of the cloud; a few far-out words may sit at the edge.
    const distances = nodes.map((n) => Math.hypot(n.x, n.y, n.z)).sort((x, y) => x - y);
    const reach = Math.max(40, distances[Math.floor(distances.length * 0.85)]);
    return Math.min(el.clientWidth, el.clientHeight) / (1.8 * reach);
  }

  // --- Animation: the forces, the slow turn, the fade and the glide --------

  // The cloud stops turning while the pointer is over it or a word is selected, so words are easy to hit.
  const turning = () => !still.current && !inside.current && !selectedRef.current && !drag.current.node && !glide.current;

  function loop() {
    let busy = false;
    if (settling.current) {
      settling.current = step(sim.current!, GLOBAL) || Boolean(drag.current.node);
      if (!fitted.current) view.current.zoom = fitZoom();
      busy = settling.current;
    }
    if (turning()) {
      view.current.yaw += SPIN;
      busy = true;
    }
    const fd = fade.current;
    if (Math.abs(fd.target - fd.value) > 0.01) {
      fd.value += (fd.target - fd.value) * 0.18;
      busy = true;
    } else {
      fd.value = fd.target;
      if (!fd.target) fd.id = undefined;
    }
    const g = glide.current;
    if (g) {
      const t = Math.min(1, (performance.now() - g.start) / GLIDE_MS);
      const e = ease(t);
      view.current = {
        yaw: mix(g.from.yaw, g.to.yaw, e),
        pitch: mix(g.from.pitch, g.to.pitch, e),
        zoom: mix(g.from.zoom, g.to.zoom, e),
        cx: mix(g.from.cx, g.to.cx, e),
        cy: mix(g.from.cy, g.to.cy, e),
        cz: mix(g.from.cz, g.to.cz, e),
      };
      if (t < 1) busy = true;
      else glide.current = undefined;
    }
    draw();
    if (busy) frame.current = requestAnimationFrame(loop);
    else looping.current = false;
  }

  /** Starts the loop if it isn't running. With reduced motion, everything lands at once and nothing turns. */
  function kick() {
    if (still.current) {
      if (settling.current) settle(sim.current!, GLOBAL, 400);
      settling.current = Boolean(drag.current.node);
      if (!fitted.current) view.current.zoom = fitZoom();
      fade.current.value = fade.current.target;
      if (!fade.current.target) fade.current.id = undefined;
      if (glide.current) view.current = glide.current.to;
      glide.current = undefined;
      if (!settling.current) return draw();
    }
    if (looping.current) return;
    looping.current = true;
    frame.current = requestAnimationFrame(loop);
  }

  function run() {
    settling.current = true;
    kick();
  }

  useEffect(() => {
    setTouchOnly(window.matchMedia("(hover: none)").matches);
  }, []);

  useEffect(() => {
    still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    colors.current = {
      plum: read("--color-plum", "#572952"),
      counter: read("--color-counter", "#2f5d8a"),
      ink: read("--color-ink", "#211b2a"),
      faint: read("--color-faint", "#958e9f"),
      paper: read("--color-paper", "#f7f5f8"),
    };
    run();
    return () => {
      cancelAnimationFrame(frame.current);
      looping.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.current]);

  // Place the box as soon as it appears or changes.
  useLayoutEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peek, selected]);

  // A box left open on a word outside a newly selected group closes.
  useEffect(() => {
    const group = highlighted();
    if (group && peekRef.current && !group.has(peekRef.current)) setPeek(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // Fade the highlight towards the selected word, or away when nothing is selected.
  useEffect(() => {
    if (selected) fade.current = { ...fade.current, id: selected, target: 1, value: fade.current.id === selected ? fade.current.value : Math.min(fade.current.value, 0.4) };
    else fade.current.target = 0;
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (!fitted.current) view.current.zoom = fitZoom();
      draw();
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Pointer handling -----------------------------------------------------

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ node?: SimNode; scale: number; x: number; y: number; moved: boolean; pinch?: number }>({ scale: 1, x: 0, y: 0, moved: false });

  /** The nearest word under the pointer. */
  /** The nearest word under the pointer, among `only` when given. Fingers get a larger target. */
  function nodeAt(event: { clientX: number; clientY: number; pointerType?: string }, only?: Set<string>) {
    const slack = event.pointerType === "touch" || event.pointerType === "pen" ? 18 : 6;
    const rect = canvas.current!.getBoundingClientRect();
    const [x, y] = [event.clientX - rect.left, event.clientY - rect.top];
    let best: { p: Placed; d: number } | undefined;
    for (const p of placed.current) {
      if (only && !only.has(p.node.id)) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      // Within reach, the closest dot wins; among equally close ones, the nearest in depth.
      if (d < radiusOf(p.node) * Math.sqrt(p.scale) + slack && (!best || d < best.d - 2 || (Math.abs(d - best.d) <= 2 && p.depth < best.p.depth)))
        best = { p, d };
    }
    return best?.p;
  }

  /** The selected word and its related words, or nothing when no word is selected. */
  function highlighted() {
    const id = selectedRef.current;
    if (!id) return undefined;
    const group = new Set([id]);
    for (const e of sim.current!.edges) {
      if (e.source.id === id) group.add(e.target.id);
      if (e.target.id === id) group.add(e.source.id);
    }
    return group;
  }

  function openPeek(id: string) {
    window.clearTimeout(closing.current);
    setPeek(id);
  }

  /** Closes the box after a moment, so the pointer can cross the gap into it. */
  function closePeek() {
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(() => {
      if (!inBox.current && !hover.current) setPeek(undefined);
    }, 250);
  }

  function zoomBy(factor: number) {
    fitted.current = true;
    glide.current = undefined;
    view.current.zoom = clamp(view.current.zoom * factor, 0.05, 6);
    kick();
    draw();
  }

  useEffect(() => {
    const el = canvas.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.0015));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  function down(event: React.PointerEvent) {
    try {
      canvas.current!.setPointerCapture(event.pointerId);
    } catch {}
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    glide.current = undefined;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { scale: 1, x: 0, y: 0, moved: true, pinch: Math.hypot(a.x - b.x, a.y - b.y) };
      return;
    }
    const hit = nodeAt(event);
    drag.current = { node: hit?.node, scale: hit?.scale ?? 1, x: event.clientX, y: event.clientY, moved: false };
    if (hit) {
      hit.node.fixed = true;
      // Warm the simulation well, so linked words follow the dragged one.
      sim.current!.heat = Math.max(sim.current!.heat, 0.5);
      run();
    }
  }

  function move(event: React.PointerEvent) {
    const last = pointers.current.get(event.pointerId);
    if (!last) {
      // Hovering with a mouse enlarges a word and opens its box; while a word is selected, only
      // it and its related words respond, not the faded ones behind.
      const over = event.pointerType === "mouse" ? nodeAt(event, highlighted())?.node.id : undefined;
      if (over !== hover.current) {
        hover.current = over;
        if (over) openPeek(over);
        else closePeek();
        canvas.current!.style.cursor = over ? "pointer" : "grab";
        draw();
      }
      return;
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const d = drag.current;
    if (d.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      zoomBy(distance / d.pinch);
      d.pinch = distance;
      return;
    }
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    if (Math.hypot(event.clientX - d.x, event.clientY - d.y) > 5) d.moved = true;
    if (d.node) {
      const shift = unproject(dx, dy, d.scale);
      d.node.x += shift.x;
      d.node.y += shift.y;
      d.node.z += shift.z;
      sim.current!.heat = Math.max(sim.current!.heat, 0.3);
    } else {
      // Dragging the background turns the cloud.
      view.current.yaw += dx * TURN;
      view.current.pitch = clamp(view.current.pitch + dy * TURN, -1.4, 1.4);
      kick();
      draw();
    }
  }

  function up(event: React.PointerEvent) {
    pointers.current.delete(event.pointerId);
    const d = drag.current;
    if (d.pinch) {
      if (!pointers.current.size) drag.current = { scale: 1, x: 0, y: 0, moved: false };
      return;
    }
    if (d.node) {
      d.node.fixed = false;
      if (!d.moved) {
        // On touch screens the selected word's box stays open until empty space or another word is tapped.
        setPeek(undefined);
        turnTo(d.node.id);
      }
    } else if (!d.moved) {
      setSelected(undefined);
      setPeek(undefined);
    }
    drag.current = { scale: 1, x: 0, y: 0, moved: false };
    kick();
  }

  // --- Search: turn a word to the front ----------------------------------

  const query = normalizeTerm(search);
  const matches = query ? terms.filter((t) => normalizeTerm(t.term).startsWith(query)).slice(0, 5) : [];

  function glideTo(to: View) {
    const from = { ...view.current };
    // Take the short way round.
    const turn = ((((to.yaw - from.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    glide.current = { from, to: { ...to, yaw: from.yaw + turn }, start: performance.now() };
    kick();
  }

  /**
   * Selects a word and turns the cloud so that the word sits in the middle and its related words
   * are spread out across the screen, not hidden behind one another: of many viewing angles, the
   * one where they differ least in depth.
   */
  function turnTo(id: string) {
    const n = sim.current!.nodes.find((node) => node.id === id);
    if (!n) return;
    setSelected(id);
    fitted.current = true;
    const others = sim.current!.edges.flatMap((e) => (e.source === n ? [e.target] : e.target === n ? [e.source] : []));
    const offsets = others.map((o) => [o.x - n.x, o.y - n.y, o.z - n.z]);
    const total = offsets.reduce((sum, [x, y, z]) => sum + x * x + y * y + z * z, 0) || 1;
    // The direction the viewer looks from now; ties go to the angle closest to it.
    const { yaw, pitch } = view.current;
    const now = [-Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw)];
    let best = now;
    let bestScore = Infinity;
    const tries = 400;
    for (let i = 0; i < tries; i++) {
      const lift = 1 - (2 * (i + 0.5)) / tries;
      const flat = Math.sqrt(1 - lift * lift);
      const angle = i * 2.39996;
      const dir = [flat * Math.cos(angle), lift, flat * Math.sin(angle)];
      const depth = offsets.reduce((sum, [x, y, z]) => sum + (x * dir[0] + y * dir[1] + z * dir[2]) ** 2, 0);
      const facing = dir[0] * now[0] + dir[1] * now[1] + dir[2] * now[2];
      const score = depth / total + 0.15 * (1 - Math.abs(facing));
      if (score < bestScore) [best, bestScore] = [facing < 0 ? dir.map((v) => -v) : dir, score];
    }
    const [dx, dy, dz] = best;
    const spread = Math.max(60, ...offsets.map(([x, y, z]) => Math.hypot(x, y, z)));
    const el = canvas.current!;
    glideTo({
      yaw: Math.atan2(dx, dz) + Math.PI,
      pitch: clamp(Math.atan2(-dy, Math.hypot(dx, dz)), -1.4, 1.4),
      zoom: clamp(Math.min(el.clientWidth, el.clientHeight) / (2.8 * spread), fitZoom(), 3),
      cx: n.x,
      cy: n.y,
      cz: n.z,
    });
  }

  function focusOn(id: string) {
    setSearch("");
    turnTo(id);
  }

  /** Turns back to the overview, with every word in view. */
  function showAll() {
    setSelected(undefined);
    glideTo({ yaw: view.current.yaw, pitch: -0.25, zoom: fitZoom(), cx: 0, cy: 0, cz: 0 });
  }

  const unlinked = terms.length - linkedIds.size;
  // The box shows the word being pointed at, or else the selected word.
  const shown = peek ?? (touchOnly ? selected : undefined);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-0 flex-1">
          <input
            className="field rounded-full! py-2.5!"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && matches[0] && focusOn(matches[0].id)}
            placeholder="Find a word in the graph"
            aria-label="Find a word in the graph"
            autoCapitalize="none"
          />
          {matches.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
              {matches.map((t) => (
                <li key={t.id}>
                  <button type="button" className="w-full cursor-pointer px-4 py-2 text-left font-serif text-lg hover:bg-wash" onClick={() => focusOn(t.id)}>
                    {t.term}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {unlinked > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="size-4 accent-plum" checked={onlyLinked} onChange={(e) => setOnlyLinked(e.target.checked)} />
            Hide {unlinked} unlinked
          </label>
        )}
      </div>

      <div ref={box} className="relative overflow-hidden rounded-2xl border border-line bg-paper">
        <canvas
          ref={canvas}
          aria-hidden
          className="block h-[62dvh] min-h-[360px] w-full cursor-grab touch-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerEnter={(e) => e.pointerType === "mouse" && (inside.current = true)}
          onPointerLeave={(e) => {
            // A finger lifting also counts as leaving; only a mouse moving away should close the box.
            if (e.pointerType !== "mouse") return;
            inside.current = false;
            hover.current = undefined;
            closePeek();
            kick();
            draw();
          }}
        />
        <div className="absolute top-2 right-2 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/90 text-muted backdrop-blur">
          {[
            { label: "Zoom in", text: "+", action: () => zoomBy(1.3) },
            { label: "Zoom out", text: "−", action: () => zoomBy(1 / 1.3) },
            { label: "Show all", text: "⤢", action: showAll },
          ].map((b) => (
            <button key={b.label} type="button" title={b.label} onClick={b.action} className="grid size-9 cursor-pointer place-items-center text-lg hover:bg-wash hover:text-ink">
              {b.text}
            </button>
          ))}
        </div>
        {shown && info.get(shown) && (
          <div
            ref={peekBox}
            className="invisible absolute top-0 left-0 z-10 w-60 rounded-xl border border-line bg-surface px-3.5 py-3 shadow-md"
            onPointerEnter={() => {
              inBox.current = true;
              inside.current = true;
              window.clearTimeout(closing.current);
            }}
            onPointerLeave={(e) => {
              inBox.current = false;
              // Back onto the graph sets this again; anywhere else lets the cloud turn.
              inside.current = false;
              kick();
              if (e.pointerType === "mouse") closePeek();
            }}
          >
            <p className="font-serif text-lg leading-tight break-words">{info.get(shown)!.term}</p>
            {info.get(shown)!.meaning && <p className="mt-1 line-clamp-4 text-sm text-muted">{info.get(shown)!.meaning}</p>}
            <Link href={`/words/${shown}`} className="link mt-2 inline-block text-sm">Open word</Link>
          </div>
        )}
        <p className="pointer-events-none absolute bottom-2 left-3 flex gap-4 text-xs text-muted" aria-hidden>
          <span className="inline-flex items-center gap-1.5">
            <svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--color-plum)" strokeWidth="2" /></svg>
            similar
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--color-counter)" strokeWidth="2" strokeDasharray="4 3" /></svg>
            opposite
          </span>
        </p>
      </div>

      <p className="text-sm text-muted">
        Drag to turn the cloud, pinch or scroll to zoom, drag a word to pull it about. Point at a word to read its meaning,
        and click it to bring its connections to the front.
      </p>
    </div>
  );
}
