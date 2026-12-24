/** Where things are. Local metres around plac Chrobrego: x east, y up from 318.5 m a.s.l., z south. */
export type V2 = [number, number];
export type V3 = [number, number, number];

export interface City {
  poly: Uint16Array; vert: Int16Array; rpoly: Uint16Array; rvert: Int16Array; homes: Int16Array; terr: Int16Array; far: Int16Array;
  street: Int16Array; lift: Int16Array; stars: Int16Array; lamps: Int16Array; trees: Int16Array;
}

export async function loadCity(url: string): Promise<City> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`city data: HTTP ${r.status} for ${url}`);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
  if (magic !== 'BB24') throw new Error(`city data: unexpected header "${magic}" in ${url}`);
  const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Record<string, [string, number, number]>;
  const out: Record<string, ArrayBufferView> = {};
  for (const [k, [type, off, size]] of Object.entries(head)) out[k] = type === 'uint16' ? new Uint16Array(buf, 8 + n + off, size) : new Int16Array(buf, 8 + n + off, size);
  return out as unknown as City;
}

/** The dance floor, the tree, the fountain. */
export const FLOOR = { x: 3, z: -1.5, r: 8.6 };
export const TREE = { x: 16.9, z: 11.1, r: 3.8, h: 15 };
export const FOUNTAIN = { x: -11.25, z: 9.7, r: 2.9 };
/** Underpass stairs in the north-east of the square. */
export const PIT: V2[] = [[10.3, -15], [18.1, -12.2], [20.6, -20], [18.4, -24.7]];

/** Castle plan, from the surveyed footprint. */
export const TOWER = { nw: [-9.21, 51.02] as V2, ne: [-0.33, 53.8] as V2, sw: [-12.08, 59.66] as V2, se: [-3.2, 62.44] as V2 };
export const FACADE = { a: [-0.33, 53.8] as V2, b: [19.4, 58.36] as V2 };
export const TURRET = { x: 23.15, z: 60.75, r: 3.55 };
/** Frame of the whole north front for projection: origin at the tower's west corner, metres along the front. */
export const FRONT = { x: -9.21, z: 51.02, tx: 0.9728, tz: 0.2316, w: 37 };

let terr: Int16Array;
export function setTerrain(c: City): void { terr = c.terr; }

export const yLow = (x: number, z: number): number => 0.15 - 0.012 * x + 0.014 * z;
const yUp = (x: number): number => 2.4 - 0.073 * x;
/** North edge of the wedge of steps that climbs from the square to the upper pavement. */
export const STEPS = { x: -19.7, z: 6.4, dx: 0.9653, dz: 0.2611, south: 19.2 };
export const stepS = (x: number, z: number): number => -(x - STEPS.x) * STEPS.dz + (z - STEPS.z) * STEPS.dx;
export const TREAD = 0.34, RISE = 0.15;
/** Height of the steps at distance s from their lower edge: eight steps, a landing, nine more. */
export function stepRise(s: number): number {
  if (s <= 0) return 0;
  if (s < 5.6) return RISE * Math.min(8, Math.floor(s / TREAD) + 1);
  return RISE * (8 + Math.min(9, Math.floor((s - 5.6) / TREAD) + 1));
}
export function inside(p: V2[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i]!, [xj, zj] = p[j]!; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; }
  return c;
}
export function dtm(x: number, z: number): number {
  const u = Math.min(319.99, Math.max(0, x / 2 + 160)), v = Math.min(319.99, Math.max(0, z / 2 + 160)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * 321 + i;
  return ((terr[k]! * (1 - f) + terr[k + 1]! * f) * (1 - g) + (terr[k + 321]! * (1 - f) + terr[k + 322]! * f) * g) / 100;
}
const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const inWedge = (x: number, z: number): boolean => x > STEPS.x && z < STEPS.south && stepS(x, z) > 0 && x < 18.2;
/** Stairs over the lawn from the pavement to the castle gate: a tread is 0.46 m deep, a riser 0.165 m high. */
export const STAIR = { a: [24.6, 36.6] as V2, ex: -0.491, ez: 0.8712, len: 12.63, half: 1.9, tread: 0.459, y0: 1.1, rise: 0.165, top: 5.24 };
export function stairY(x: number, z: number): number | null {
  const dx = x - STAIR.a[0], dz = z - STAIR.a[1], s = dx * STAIR.ex + dz * STAIR.ez, w = dz * STAIR.ex - dx * STAIR.ez; if (s < 0 || s > STAIR.len || Math.abs(w) > STAIR.half) return null;
  return Math.min(STAIR.top, STAIR.y0 + STAIR.rise * (Math.floor(s / STAIR.tread) + 1));
}
/** What people stand on. */
export const groundY = (x: number, z: number): number => stairY(x, z) ?? soilY(x, z);
/** The ground itself, without the stairs built over the lawn. */
export function soilY(x: number, z: number): number {
  if (inWedge(x, z)) return Math.min(yLow(x, z) + stepRise(stepS(x, z)), Math.max(yLow(x, z), yUp(x) + 0.05));
  const d = dtm(x, z);
  // the lower square is laid flat; the survey takes over at its rim
  const low = ss(-23, -20, x) * ss(27, 23.5, x) * ss(-27, -24, z) * ss(2, -0.2, stepS(x, z) + (x > 18 ? 0 : 0));
  // the survey smears the steps; the upper pavement is laid straight across
  const up = ss(-22, -19.5, x) * ss(30, 20, x) * ss(18, 19.2, z) * ss(30, 23, z);
  const h = d * (1 - low) + yLow(x, z) * low;
  return h * (1 - up) + yUp(x) * up;
}
export const facadeY = 6;
