import type { Link, LinkKind } from "./types";

/** A word in the simulation. `z` stays 0 in a flat (2D) layout. */
export type SimNode = {
  id: string;
  term: string;
  depth: number;
  degree: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fixed?: boolean;
};
export type SimEdge = { source: SimNode; target: SimNode; kind: LinkKind };
export type Sim = { nodes: SimNode[]; edges: SimEdge[]; heat: number };

/** The expanded words and everything linked to them: what the graph shows. */
export function visible(expanded: Iterable<string>, links: Link[]) {
  const ids = new Set(expanded);
  for (const id of [...ids])
    for (const l of links) {
      if (l.a === id) ids.add(l.b);
      else if (l.b === id) ids.add(l.a);
    }
  return ids;
}


export const RADIUS = { center: 42, word: 35 };

/** How strongly words push apart and links pull together. */
export type Forces = {
  charge: number;
  collide: number;
  length: Record<LinkKind, number>;
  pull: number;
  gravity: number;
  // Words with no links: weaker pull, so they settle in a ring around the clusters.
  lone: number;
  reach: number;
  dims: 2 | 3;
};

// Opposites settle further apart than similar words, so groups and their opposites separate.
/** A word and its neighbours, drawn as large circles with names inside. */
export const LOCAL: Forces = { charge: 5000, collide: 2 * RADIUS.word + 24, length: { similar: 150, opposite: 220 }, pull: 0.04, gravity: 0.008, lone: 0.008, reach: Infinity, dims: 2 };
/** Every word at once, as a 3D cloud of dots: tighter, and far-apart words stop pushing to keep it fast. */
export const GLOBAL: Forces = { charge: 3200, collide: 72, length: { similar: 115, opposite: 210 }, pull: 0.05, gravity: 0.003, lone: 0.0015, reach: 450, dims: 3 };

/**
 * Builds the simulation for the given words. Words already on screen keep their place, new ones
 * appear beside a word they are linked to, and the rest start on a spiral, so a visit looks the same each time.
 */
export function createSim(centerId: string, ids: Set<string>, links: Link[], termOf: Map<string, string>, previous?: Sim, dims: 2 | 3 = 2): Sim {
  const inside = links.filter((l) => ids.has(l.a) && ids.has(l.b));
  const before = new Map(previous?.nodes.map((n) => [n.id, n]));
  const nodes: SimNode[] = [...ids].map((id, i) => {
    const old = before.get(id);
    const parent = old ? undefined : inside.map((l) => before.get(l.a === id ? l.b : l.b === id ? l.a : "")).find(Boolean);
    const angle = i * 2.4;
    const radius = parent ? 70 : dims === 3 ? 30 * Math.cbrt(i + 1) : 40 * Math.sqrt(i);
    // In 3D, points spread over a sphere (a golden spiral), growing outwards.
    const lift = dims === 3 ? 1 - 2 * ((i * 0.618034) % 1) : 0;
    const flat = Math.sqrt(1 - lift * lift);
    return {
      id,
      term: termOf.get(id) ?? "",
      depth: id === centerId ? 0 : 1,
      degree: links.filter((l) => l.a === id || l.b === id).length,
      x: old?.x ?? (parent?.x ?? 0) + radius * flat * Math.cos(angle),
      y: old?.y ?? (parent?.y ?? 0) + radius * flat * Math.sin(angle),
      z: old?.z ?? (parent?.z ?? 0) + radius * lift,
      vx: 0,
      vy: 0,
      vz: 0,
    };
  });
  const at = new Map(nodes.map((n) => [n.id, n]));
  const edges = inside.map((l) => ({ source: at.get(l.a)!, target: at.get(l.b)!, kind: l.kind }));
  return { nodes, edges, heat: 1 };
}

/** One step of the simulation. Returns false once it has come to rest. */
export function step(sim: Sim, forces: Forces = LOCAL) {
  const { nodes, edges } = sim;
  const heat = sim.heat;
  const deep = forces.dims === 3;
  // Every pair pushes apart.
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dz = deep ? b.z - a.z : 0;
      let distance = Math.hypot(dx, dy, dz);
      if (distance > forces.reach) continue;
      if (distance < 1) [dx, dy, dz, distance] = [Math.random() - 0.5, Math.random() - 0.5, deep ? Math.random() - 0.5 : 0, 1];
      // Circles that touch push hard, so names never sit on top of each other.
      const touching = Math.max(0, forces.collide - distance);
      const push = ((forces.charge / (distance * distance)) * heat + touching * 0.5) / distance;
      a.vx -= dx * push;
      a.vy -= dy * push;
      a.vz -= dz * push;
      b.vx += dx * push;
      b.vy += dy * push;
      b.vz += dz * push;
    }
  // Links pull towards their length.
  for (const { source, target, kind } of edges) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const dz = deep ? target.z - source.z : 0;
    const distance = Math.max(1, Math.hypot(dx, dy, dz));
    const pull = ((distance - forces.length[kind]) * forces.pull * heat) / distance;
    source.vx += dx * pull;
    source.vy += dy * pull;
    source.vz += dz * pull;
    target.vx -= dx * pull;
    target.vy -= dy * pull;
    target.vz -= dz * pull;
  }
  let moving = 0;
  for (const n of nodes) {
    // The centre word is held near the middle; the rest drift gently towards it.
    const gravity = n.depth === 0 ? 0.12 : n.degree ? forces.gravity : forces.lone;
    n.vx = (n.vx - n.x * gravity * heat) * 0.6;
    n.vy = (n.vy - n.y * gravity * heat) * 0.6;
    n.vz = deep ? (n.vz - n.z * gravity * heat) * 0.6 : 0;
    if (n.fixed) {
      n.vx = n.vy = n.vz = 0;
      continue;
    }
    n.x += n.vx;
    n.y += n.vy;
    n.z += n.vz;
    moving = Math.max(moving, Math.abs(n.vx) + Math.abs(n.vy) + Math.abs(n.vz));
  }
  sim.heat = Math.max(0.02, heat * 0.985);
  return sim.heat > 0.03 || moving > 0.05;
}

/** Runs to rest at once, for people who prefer reduced motion. */
export function settle(sim: Sim, forces: Forces = LOCAL, limit = 600) {
  for (let i = 0; i < limit && step(sim, forces); i++);
  return sim;
}
