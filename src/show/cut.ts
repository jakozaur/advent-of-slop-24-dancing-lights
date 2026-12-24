import list from './cut.json';
import type { Clock, SectionId } from './score';

/** What the page plays: ninety seconds out of a four-minute evening. cut.json lists the pieces in beats of their section; tools/music/show.py plays the same ones for the soundtrack, with a bridge at every join. */
export class Cut {
  readonly end = list.length; /** The evening's second on the title page: the Maluch. */ readonly poster: number; private pieces: { at: number; from: number; to: number }[] = [];
  constructor(clock: Clock) {
    const sec = (s: string): number => { const [id, b] = s.split(' '); return clock.time(id as SectionId, Number(b)); }; let at = 0;
    for (const p of list.pieces) { const from = sec(p.from), to = p.to ? sec(p.to) : from + this.end - at; this.pieces.push({ at, from, to }); at += to - from; }
    if (Math.abs(at - this.end) > 1e-6) throw new Error(`cut.json: the pieces last ${at.toFixed(2)} s, not ${this.end}`); this.poster = sec(list.thumbnail);
  }
  /** Number of the piece that plays at second t of the cut. */
  piece(t: number): number { let i = this.pieces.length - 1; while (i > 0 && t < this.pieces[i]!.at) i--; return i; }
  /** Second of the evening at second t of the cut. After the end the evening goes on. */
  show(t: number): number { const p = this.pieces[this.piece(t)]!; return p.from + t - p.at; }
  /** The last moment before piece i, in seconds of the evening. */
  before(i: number): number { return this.pieces[i - 1]!.to - 1e-3; }
  /** Second of the cut at which second s of the evening, or the first thing after it, comes on. */
  find(s: number): number { const p = this.pieces.find((q) => s < q.to); return p ? p.at + Math.max(0, s - p.from) : this.end; }
}
