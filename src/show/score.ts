/** The cue sheet written by tools/music/show.py together with the soundtrack: beats, notes and loudness curves. */
export type SectionId = 'prolog' | 'kujawiak' | 'krakowiak' | 'oberek' | 'pause' | 'polonez' | 'epilog';
export interface Section { id: SectionId; bar: number; beats: number[] }
export interface Score {
  duration: number; fps: number; stems: string[]; env: Uint8Array; frames: number; sections: Section[];
  melody: [number, number, number][]; bell: [number, number, number][]; kick: number[]; clap: number[]; crash: number[]; stomp: number[];
}
export async function loadScore(url: string): Promise<Score> {
  const r = await fetch(url); if (!r.ok) throw new Error(`cue sheet: HTTP ${r.status} for ${url}`);
  const j = (await r.json()) as Omit<Score, 'env' | 'frames'> & { env: string }, raw = atob(j.env), env = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) env[i] = raw.charCodeAt(i);
  return { ...j, env, frames: raw.length / j.stems.length };
}

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeIO = (t: number): number => { const c = clamp(t); return c * c * c * (c * (c * 6 - 15) + 10); };
/** Smooth curve through [x, value] knots: monotone cubic, flat ends. */
export function knots(x: number, k: readonly (readonly [number, number])[]): number {
  const n = k.length; if (x <= k[0]![0]) return k[0]![1]; if (x >= k[n - 1]![0]) return k[n - 1]![1]; let i = 0; while (x > k[i + 1]![0]) i++;
  const d = (j: number) => (j < 0 || j >= n - 1 ? 0 : (k[j + 1]![1] - k[j]![1]) / (k[j + 1]![0] - k[j]![0])), m = (j: number) => { const a = d(j - 1), b = d(j); return j === 0 || j === n - 1 || a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = k[i + 1]![0] - k[i]![0], t = (x - k[i]![0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * k[i]![1] + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * k[i + 1]![1] + (t3 - t2) * h * m(i + 1);
}
/** Same knots, straight lines. */
export function lin(x: number, k: readonly (readonly [number, number])[]): number {
  const n = k.length; if (x <= k[0]![0]) return k[0]![1]; for (let i = 0; i < n - 1; i++) if (x < k[i + 1]![0]) return mix(k[i]![1], k[i + 1]![1], (x - k[i]![0]) / (k[i + 1]![0] - k[i]![0])); return k[n - 1]![1];
}

export class Clock {
  constructor(readonly s: Score) {}
  start(id: SectionId): number { return this.sec(id).beats[0]!; }
  end(id: SectionId): number { const b = this.sec(id).beats; return b[b.length - 1]!; }
  sec(id: SectionId): Section { const s = this.s.sections.find((q) => q.id === id); if (!s) throw new Error(`cue sheet: no section "${id}"`); return s; }
  /** Section at show time t. */
  at(t: number): Section { const q = this.s.sections; for (let i = q.length - 1; i > 0; i--) if (t >= q[i]!.beats[0]!) return q[i]!; return q[0]!; }
  /** Beats (fractional) since the start of a section; runs on past both ends at the edge tempo. */
  beat(id: SectionId, t: number): number {
    const b = this.sec(id).beats, n = b.length - 1; if (t <= b[0]!) return (t - b[0]!) / (b[1]! - b[0]!); if (t >= b[n]!) return n + (t - b[n]!) / (b[n]! - b[n - 1]!);
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m]! <= t) lo = m; else hi = m; } return lo + (t - b[lo]!) / (b[lo + 1]! - b[lo]!);
  }
  time(id: SectionId, beat: number): number { const b = this.sec(id).beats, n = b.length - 1; if (beat <= 0) return b[0]! + beat * (b[1]! - b[0]!); if (beat >= n) return b[n]! + (beat - n) * (b[n]! - b[n - 1]!); const i = Math.floor(beat); return mix(b[i]!, b[i + 1]!, beat - i); }
  env(stem: string, t: number): number { const i = this.s.stems.indexOf(stem); if (i < 0) throw new Error(`cue sheet: no stem "${stem}"`); const f = clamp(t * this.s.fps, 0, this.s.frames - 2), k = Math.floor(f), o = i * this.s.frames; return mix(this.s.env[o + k]!, this.s.env[o + k + 1]!, f - k) / 255; }
}
/** exp decay since the latest of the sorted times before t. */
export function pulse(ts: readonly number[], t: number, decay: number): number { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m]! <= t) lo = m + 1; else hi = m; } return lo ? Math.exp(-(t - ts[lo - 1]!) / decay) : 0; }
