"use client";

import Link from "next/link";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { RADIUS, createSim, settle, step, visible, type Sim, type SimNode } from "@/lib/force";
import type { Link as WordLink, LinkKind } from "@/lib/types";

export type Term = { id: string; term: string; meaning: string | null };

const EDGE: Record<LinkKind, { stroke: string; dash?: string }> = {
  similar: { stroke: "var(--color-plum)" },
  opposite: { stroke: "var(--color-counter)", dash: "7 5" },
};
const HEIGHT = 420;

/** Shortens a word to fit inside its circle. */
const shorten = (term: string, radius: number) => {
  const room = Math.floor((radius * 2 - 8) / 6.2);
  return term.length > room ? `${term.slice(0, room - 1)}…` : term;
};

/**
 * A live graph of linked words: drag words around, drag the background to pan, pinch or scroll
 * to zoom, tap a word to select it, and expand it to bring its own links in.
 */
export function WordGraph({ centerId, terms, links }: { centerId: string; terms: Term[]; links: WordLink[] }) {
  const termOf = useMemo(() => new Map(terms.map((t) => [t.id, t.term])), [terms]);
  const info = useMemo(() => new Map(terms.map((t) => [t.id, t])), [terms]);
  const [expanded, setExpanded] = useState(() => new Set([centerId]));
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [width, setWidth] = useState(600);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const sim = useRef<Sim>(undefined);
  const frame = useRef(0);
  const still = useRef(false);
  // Keeps every word in view until the person pans or zooms themselves.
  const autoFit = useRef(true);
  const size = useRef({ width: 600 });
  size.current.width = width;

  function fit() {
    const nodes = sim.current!.nodes;
    const pad = RADIUS.center + 16;
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
    const zoom = Math.min(1.2, size.current.width / (maxX - minX), HEIGHT / (maxY - minY));
    setView({ zoom, x: (-(minX + maxX) / 2) * zoom, y: (-(minY + maxY) / 2) * zoom });
  }

  // Rebuilt when links change or a word is expanded, keeping words where they were.
  const ids = useMemo(() => visible(expanded, links), [expanded, links]);
  sim.current = useMemo(() => createSim(centerId, ids, links, termOf, sim.current), [centerId, ids, links, termOf]);

  function run() {
    cancelAnimationFrame(frame.current);
    if (still.current) {
      settle(sim.current!);
      if (autoFit.current) fit();
      return redraw();
    }
    const tick = () => {
      const moving = step(sim.current!);
      if (autoFit.current) fit();
      redraw();
      if (moving) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    run();
    return () => cancelAnimationFrame(frame.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.current]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  // Scrolling over the graph zooms it, around the pointer.
  useEffect(() => {
    const el = svg.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  function zoomBy(factor: number, clientX?: number, clientY?: number) {
    autoFit.current = false;
    const rect = svg.current!.getBoundingClientRect();
    const px = clientX === undefined ? 0 : clientX - rect.left - rect.width / 2;
    const py = clientY === undefined ? 0 : clientY - rect.top - rect.height / 2;
    setView((v) => {
      const zoom = Math.min(3, Math.max(0.3, v.zoom * factor));
      const k = zoom / v.zoom;
      return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }

  // Pointer handling: one finger or mouse on a word drags it, on the background pans; two fingers pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ node?: SimNode; startX: number; startY: number; moved: boolean; pinch?: number }>({ startX: 0, startY: 0, moved: false });
  const lastTap = useRef({ id: "", at: 0 });

  const toGraph = (clientX: number, clientY: number) => {
    const rect = svg.current!.getBoundingClientRect();
    return {
      x: (clientX - rect.left - rect.width / 2 - view.x) / view.zoom,
      y: (clientY - rect.top - rect.height / 2 - view.y) / view.zoom,
    };
  };

  function down(event: React.PointerEvent, node?: SimNode) {
    event.stopPropagation();
    try {
      svg.current!.setPointerCapture(event.pointerId);
    } catch {}
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { startX: 0, startY: 0, moved: true, pinch: Math.hypot(a.x - b.x, a.y - b.y) };
      return;
    }
    drag.current = { node, startX: event.clientX, startY: event.clientY, moved: false };
    if (node) {
      node.fixed = true;
      sim.current!.heat = Math.max(sim.current!.heat, 0.4);
      run();
    }
  }

  function move(event: React.PointerEvent) {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const d = drag.current;
    if (d.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      zoomBy(distance / d.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      d.pinch = distance;
      return;
    }
    if (Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 5) d.moved = true;
    if (d.node) {
      Object.assign(d.node, toGraph(event.clientX, event.clientY));
      sim.current!.heat = Math.max(sim.current!.heat, 0.3);
      if (still.current) redraw();
    } else {
      autoFit.current = false;
      setView((v) => ({ ...v, x: v.x + event.clientX - last.x, y: v.y + event.clientY - last.y }));
    }
  }

  function up(event: React.PointerEvent) {
    pointers.current.delete(event.pointerId);
    const d = drag.current;
    if (d.pinch) return void (pointers.current.size === 0 && (drag.current = { startX: 0, startY: 0, moved: false }));
    if (d.node) {
      d.node.fixed = false;
      run();
      if (!d.moved) {
        // A tap selects; a second tap on the same word expands it.
        const now = Date.now();
        if (lastTap.current.id === d.node.id && now - lastTap.current.at < 350) expand(d.node.id);
        lastTap.current = { id: d.node.id, at: now };
        setSelected(d.node.id);
      }
    } else if (!d.moved) {
      setSelected(undefined);
    }
    drag.current = { startX: 0, startY: 0, moved: false };
  }

  function expand(id: string) {
    autoFit.current = true;
    setExpanded((set) => new Set(set).add(id));
  }

  function reset() {
    setExpanded(new Set([centerId]));
    setSelected(undefined);
    autoFit.current = true;
    if (expanded.size === 1) {
      fit();
      run();
    }
  }

  const nodes = sim.current.nodes;
  const edges = sim.current.edges;
  const focus = hovered ?? selected;
  const near = focus
    ? new Set([focus, ...edges.flatMap((e) => (e.source.id === focus ? [e.target.id] : e.target.id === focus ? [e.source.id] : []))])
    : null;
  const chosen = selected ? nodes.find((n) => n.id === selected) : undefined;
  const hiddenLinks = chosen ? links.filter((l) => (l.a === chosen.id || l.b === chosen.id) && !(ids.has(l.a) && ids.has(l.b))).length : 0;

  return (
    <div className="space-y-3">
      <div ref={box} className="relative overflow-hidden rounded-2xl border border-line bg-paper" aria-hidden>
        <svg
          ref={svg}
          width={width}
          height={HEIGHT}
          className="block cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={(e) => down(e)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <g transform={`translate(${width / 2 + view.x} ${HEIGHT / 2 + view.y}) scale(${view.zoom})`}>
            {edges.map((e) => {
              const { source: a, target: b } = e;
              const dim = near && !(near.has(a.id) && near.has(b.id));
              let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
              if (angle > 90 || angle < -90) angle += 180;
              return (
                <g key={`${a.id}-${b.id}`} opacity={dim ? 0.15 : 1}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={EDGE[e.kind].stroke} strokeWidth={1.75} strokeDasharray={EDGE[e.kind].dash} />
                  <text
                    transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${angle})`}
                    textAnchor="middle"
                    dy={-5}
                    fontSize={11}
                    fill={EDGE[e.kind].stroke}
                    stroke="var(--color-paper)"
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {e.kind}
                  </text>
                </g>
              );
            })}
            {nodes.map((n) => {
              const center = n.id === centerId;
              const radius = center ? RADIUS.center : RADIUS.word;
              const dim = near && !near.has(n.id);
              const open = !expanded.has(n.id) && n.degree > edges.filter((e) => e.source === n || e.target === n).length;
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x} ${n.y})`}
                  opacity={dim ? 0.25 : 1}
                  className="cursor-pointer"
                  onPointerDown={(e) => down(e, n)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(n.id)}
                  onPointerLeave={() => setHovered(undefined)}
                >
                  {selected === n.id && <circle r={radius + 6} fill="none" stroke="var(--color-plum)" strokeOpacity={0.35} strokeWidth={5} />}
                  <circle
                    r={radius}
                    fill={center ? "var(--color-plum)" : "var(--color-wash)"}
                    stroke={center ? "var(--color-plum-dark)" : "var(--color-plum)"}
                    strokeWidth={1.5}
                    strokeDasharray={open ? "4 3" : undefined}
                  />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={center ? 15 : 13} fill={center ? "#fff" : "var(--color-ink)"} className="font-serif">
                    {shorten(n.term, radius)}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        <div className="absolute top-2 right-2 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/90 text-muted backdrop-blur">
          {[
            { label: "Zoom in", text: "+", action: () => zoomBy(1.25) },
            { label: "Zoom out", text: "−", action: () => zoomBy(0.8) },
            { label: "Reset graph", text: "⟲", action: reset },
          ].map((b) => (
            <button key={b.label} type="button" title={b.label} onClick={b.action} className="grid size-9 cursor-pointer place-items-center text-lg hover:bg-wash hover:text-ink">
              {b.text}
            </button>
          ))}
        </div>
      </div>

      {chosen ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-wash px-4 py-3">
          <div className="min-w-0">
            <p className="font-serif text-xl">{chosen.term}</p>
            {info.get(chosen.id)?.meaning && <p className="line-clamp-2 text-sm text-muted">{info.get(chosen.id)!.meaning}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            {hiddenLinks > 0 && !expanded.has(chosen.id) && (
              <button type="button" className="btn-soft px-4! py-2! text-sm" onClick={() => expand(chosen.id)}>
                Show {hiddenLinks} more {hiddenLinks === 1 ? "link" : "links"}
              </button>
            )}
            {chosen.id !== centerId && <Link href={`/words/${chosen.id}`} className="btn px-4! py-2! text-sm">Open</Link>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">Drag words around, pinch or scroll to zoom. Tap a word to select it; a dashed circle has more links to show.</p>
      )}
    </div>
  );
}
