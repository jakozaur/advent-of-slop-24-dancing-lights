import * as THREE from 'three';
import { Engine, lettering, TIERS } from './engine';
import { FreeCamera, land, PLACES } from './free';
import { S } from './world/sky';
import { C3 } from './show/cues';
import type { View } from './show/camera';
import { lin } from './show/score';
import type { V3 } from './world/site';
import { ACTS, clip, UI } from './ui';
import { CREDITS } from './credits';

type State = 'idle' | 'playing' | 'paused' | 'ended';
const GREETING = 'Wesołych Świąt', MAX_WORDS = 28;
/** Long greetings go on two lines. */
const lines = (s: string): string => { if (s.length <= 16 || !s.includes(' ')) return s; let at = -1; for (let i = 0; i < s.length; i++) if (s[i] === ' ' && Math.abs(i - s.length / 2) < Math.abs(at - s.length / 2)) at = i; return `${s.slice(0, at)}\n${s.slice(at + 1)}`; };

export class App {
  private ui: UI; private e: Engine; private state: State = 'idle'; private audio = new Audio(); private t = 0; private live = 0; private free = new FreeCamera(); private roam = false; private place = 0; private steer = false; private pointer: { x: number; y: number } | null = null; private hold = 0; private aim: V3 = [5, 30, 50];
  private touches = new Map<number, { x: number; y: number }>(); private moved = 0; private pinch = 0; private written = false; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches; private auto = true; private best = 1; private warned = false; private ms: number[] = []; private trial: { tier: number; ms: number; n: number } | null = null; private held = 0; private last = 0; private soundOk = true; private started = false; private slow = 0; private goal: number | null = null; private tries = 0; private asked = 0; private over = 0; private acts: number[] = []; private piece = 0; private v3 = new THREE.Vector3();

  constructor() {
    this.ui = new UI({ start: () => this.start(), toggle: () => this.toggle(), seek: (t) => this.seek(t), seat: (i) => this.seat(i), roam: () => this.look(), steer: (on) => this.setSteer(on), say: (s) => void this.say(s), silent: () => this.silent(), mute: (on) => { this.audio.muted = on; this.ui.muted(on); }, replay: () => this.replay(), quality: (q) => this.quality(q), calm: (on) => this.setCalm(on) }, MAX_WORDS);
    this.ui.state('idle'); this.ui.about(CREDITS); const q = (s: string) => document.querySelector<HTMLInputElement & HTMLSelectElement>(s)!; this.ui.calm(this.calm); q('#quality').addEventListener('change', () => this.quality(q('#quality').value)); q('#close').addEventListener('click', () => this.ui.closeAbout());
    this.e = new Engine(this.ui.canvas);
  }

  async run(): Promise<void> {
    const say = clip(new URLSearchParams(location.search).get('say') ?? '', MAX_WORDS) || GREETING; const a = this.audio; a.preload = 'auto'; a.src = './medley.mp3'; a.addEventListener('error', () => this.noSound(a.error?.message || `media error ${a.error?.code ?? '?'}`)); a.addEventListener('ended', () => this.finish()); a.addEventListener('pause', () => { if (this.state === 'playing' && !a.ended && this.soundOk) this.setState('paused'); }); a.addEventListener('play', () => { if (this.state === 'paused') this.setState('playing'); }); // media keys
    const drawn = await this.e.load(lines(say), GREETING, (f, w) => this.ui.progress(f, w)); this.e.stage.calm = this.calm; const { clock, cut } = this.e; this.acts = ACTS.map((a) => cut.find(clock.start(a.id))); this.ui.timeline(ACTS.map((act, i) => ({ act, t0: this.acts[i]!, t1: this.acts[i + 1] ?? cut.end })), cut.end);
    this.best = this.e.choose(); this.e.setTier(this.best); this.input(); addEventListener('resize', () => this.e.resize()); document.addEventListener('visibilitychange', () => { this.last = 0; if (document.hidden && this.state === 'playing') this.pause(); });
    this.e.canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); this.pause(); this.ui.fail('The graphics driver dropped the picture.', 'Reload the page; if it happens again, choose “Light” under About this show.'); }); this.e.canvas.addEventListener('webglcontextrestored', () => this.ui.mended());
    this.frame(0); this.frame(0); this.ui.ready(drawn ? say : GREETING); if (!drawn) this.ui.toast('The words in this link draw nothing, so the drones keep to their greeting.', 6000); document.title = 'Dancing lights'; Object.assign(window, { __ready: true, __app: this }); requestAnimationFrame((n) => this.loop(n));
  }

  // --- transport
  private get end(): number { return this.e.cut.end; }
  private start(): void { if (this.state !== 'idle') return; this.t = 0; this.started = true; if (!this.place) this.direct(); this.play(); this.ui.canvas.focus({ preventScroll: true }); }
  private play(): void { this.setState('playing'); if (!this.soundOk) return; this.cueSound(); this.audio.play().catch((e: unknown) => { const n = e instanceof DOMException ? e.name : ''; if (n === 'AbortError') return; if (n === 'NotAllowedError') { this.setState('paused'); this.ui.toast('The browser held the sound back. Press play.'); return; } this.noSound(e instanceof Error ? e.message : String(e)); }); }
  /** Send the soundtrack to the show's time. Safari drops seeks that come while another one runs, so only one is under way at a time and the loop checks that it arrived. */
  private cueSound(): void { this.goal = this.t; this.tries = 0; if (!this.audio.seeking) this.send(this.t); }
  private send(t: number): void { this.asked = performance.now(); this.audio.currentTime = t; }
  private pause(): void { if (this.state !== 'playing') return; this.audio.pause(); this.setState('paused'); }
  private toggle(): void { if (this.state === 'idle') this.start(); else if (this.state === 'playing') this.pause(); else if (this.state === 'ended') this.replay(); else this.play(); }
  private replay(): void { this.t = 0; this.written = false; if (!this.place) this.direct(); this.play(); }
  private seek(t: number): void { this.t = Math.min(this.end - 0.05, Math.max(0, t)); this.started = true; this.cueSound(); if (this.state === 'ended' || this.state === 'idle') this.play(); this.ui.wake(); }
  private finish(): void { if (this.state !== 'playing') return; this.t = this.end; this.over = this.live; this.setState('ended'); }
  private setState(s: State): void { this.state = s; this.ui.state(s); this.last = 0; }
  /** The visitor would rather not wait for the soundtrack. */
  private silent(): void { this.soundOk = false; this.goal = null; this.audio.pause(); }
  private noSound(why: string): void { if (!this.soundOk) return; this.soundOk = false; this.ui.fail('The soundtrack did not play, so the show runs silent.', `./medley.mp3: ${why}`); }

  // --- camera
  /** The title page holds one picture of the show, the Maluch. Whoever steps out of it to look around stands on the square before the first star. */
  private get titled(): boolean { return this.state === 'idle' && !this.roam; }
  /** One wide shot in place of the cuts: in calm mode, and while a visitor's words fly, because they fit in it. */
  private get wide(): boolean { return this.calm || (this.written && this.live - this.writeAt < 13.5); }
  private view(): View { const { director, cut } = this.e; return this.titled ? this.poster() : this.wide ? director.wide(this.t / this.end) : director.at(cut.show(this.t)); }
  /** The Maluch from a few steps farther back than in the show: to the right of the words in wide windows, above them in tall ones. */
  private poster(): View {
    const v = this.e.director.at(this.e.cut.poster), a = innerWidth / innerHeight, x = v.p[0] - v.q[0], z = v.p[2] - v.q[2], right = lin(a, [[1, 0], [1.33, 8], [1.6, 21], [1.8, 24], [2.2, 33]]) / Math.hypot(x, z), up = lin(a, [[0.5, 27], [0.75, 17], [1.33, 10], [1.6, 4], [2.2, 2]]);
    return { ...v, p: [v.q[0] + x * 1.35, v.p[1], v.q[2] + z * 1.35], q: [v.q[0] - z * right, v.q[1] - up, v.q[2] + x * right] };
  }
  private look(): void { const was = this.roam; if (!was) this.free.from(this.titled ? this.e.director.at(this.e.cut.show(0)) : this.view()); this.roam = true; this.ui.roaming(true); if (!was) { this.ui.seat(-1); this.ui.toast(matchMedia('(pointer: coarse)').matches ? 'Drag to look round, pinch to move.' : 'Drag to look round, W A S D to move.'); } }
  private direct(): void { this.roam = false; this.place = 0; this.free.release(); this.ui.roaming(false); this.ui.seat(0); this.ui.state(this.state); }
  private seat(i: number): void { const p = PLACES[i]; if (!p) { this.direct(); return; } this.free.from(p); this.roam = true; this.place = i; this.ui.roaming(true); this.ui.seat(i); }
  private setSteer(on: boolean): void { this.steer = on; this.ui.steering(on); if (on) this.ui.toast(matchMedia('(pointer: coarse)').matches ? 'Hold a finger where the lights should go.' : 'The lights follow your pointer. Press L to let go.'); else this.pointer = null; }
  private async say(s: string): Promise<void> { await lettering(s); if (!this.e.stage.say(this.e.drones, lines(s))) { this.ui.toast('These characters draw nothing. Try letters.'); return; } this.written = true; this.ui.toast('Up they go.'); this.writeAt = this.live; if (this.state === 'paused') this.play(); }
  private writeAt = -99;
  private setCalm(on: boolean): void { this.calm = on; this.e.stage.calm = on; this.ui.calm(on); }
  private quality(q: string): void { this.auto = q === 'auto'; this.ms = []; this.trial = null; this.held = 0; this.e.setTier(q === 'sharp' ? 0 : q === 'light' ? 4 : this.best); }

  private input(): void {
    const c = this.ui.canvas, star = (x: number, y: number) => { const r = this.ui.star.getBoundingClientRect(); return this.roam && Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2) < 60; };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.moved = 0; this.free.settle(); if (this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); } if (this.steer) this.pointer = { x: e.clientX, y: e.clientY }; if (this.ui.popped) this.ui.popup(null); });
    c.addEventListener('pointermove', (e) => { const o = this.touches.get(e.pointerId); if (this.steer && (e.pointerType === 'mouse' || o)) this.pointer = { x: e.clientX, y: e.clientY }; if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.steer && this.touches.size < 2) return; this.moved += Math.abs(dx) + Math.abs(dy); if (this.moved < 7) return; if (!this.roam) this.look();
      if (this.touches.size === 2) { const [a, b] = [...this.touches.values()], d = Math.hypot(a!.x - b!.x, a!.y - b!.y); this.free.dolly((d - this.pinch) * 0.09); this.pinch = d; } else this.free.drag(dx, dy, innerHeight); });
    const up = (e: PointerEvent) => { this.touches.delete(e.pointerId); if (this.steer && e.pointerType !== 'mouse') this.pointer = null; }; c.addEventListener('click', (e) => { if (this.moved < 7 && this.state === 'idle' && (this.titled || star(e.clientX, e.clientY))) this.start(); }); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.pointer = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.roam) this.free.dolly(-e.deltaY * (e.deltaMode ? 0.6 : 0.03)); }, { passive: false });
    addEventListener('keydown', (e) => {
      const el = e.composedPath()[0] as HTMLElement; if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return; if (e.key === 'Escape') { if (this.ui.popped) this.ui.popup(null); return; } if (el.matches('input[type=text],select')) return; const onButton = el.matches('button,a,input[type=checkbox]');
      if (e.code === 'Space') { if (onButton) return; e.preventDefault(); this.toggle(); return; } if (el.matches('input[type=range]') && e.code.startsWith('Arrow')) { e.preventDefault(); this.seek(this.t + (/Left|Down/.test(e.code) ? -5 : 5)); return; }
      if (this.state === 'idle' && !this.roam && !/^Digit/.test(e.code)) return; if (this.roam && this.free.key(e.code, true)) { e.preventDefault(); return; } if (/^Key[WASD]$/.test(e.code) && !this.roam) { this.look(); this.free.key(e.code, true); return; }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); this.seek(this.t + (e.code === 'ArrowLeft' ? -5 : 5)); } else if (e.code === 'KeyL') this.setSteer(!this.steer); else if (e.code === 'KeyM') { const m = !this.audio.muted; this.audio.muted = m; this.ui.muted(m); } else if (e.code === 'KeyF') this.ui.fullscreen(); else if (/^Digit[0-5]$/.test(e.code)) this.seat(Number(e.code[5]));
    });
    addEventListener('keyup', (e) => this.free.key(e.code, false)); addEventListener('blur', () => this.free.release());
  }

  // --- time
  private loop(now: number): void {
    requestAnimationFrame((n) => this.loop(n)); const raw = this.last ? (now - this.last) / 1000 : 0; this.last = now; if (raw > 0) this.govern(raw * 1000); const dt = Math.min(raw, 0.1); if (this.state !== 'paused') this.live += dt;
    if (this.state === 'playing') { if (this.soundOk) { const a = this.audio, run = this.arrived() && !a.paused && a.readyState >= 3; if (run) this.t += dt; if (this.goal === null) { const e = a.currentTime - this.t; this.t += Math.abs(e) > 0.15 ? e : e * Math.min(1, dt * 4); } this.slow = run ? 0 : this.slow + dt; } else { this.slow = 0; this.t += dt; } if (this.t >= this.end) this.finish(); }
    const wait = this.state === 'playing' ? this.slow : 0; this.ui.waiting(wait); this.frame(dt); this.ui.tick(this.t, this.end, now, this.state === 'playing' && !this.steer && wait < 1.2);
  }
  private arrived(): boolean {
    const a = this.audio; if (this.goal === null) return true; if (a.seeking || a.readyState < 1) return false; const off = a.currentTime - this.goal; if (off > -0.3 && off < 3) { this.goal = null; return true; }
    if (performance.now() - this.asked < 200) return false; if (++this.tries > 25) { this.audio.pause(); this.noSound(`could not move to second ${this.goal.toFixed(0)}`); return false; } this.send(this.goal); return false;
  }
  /** Steps the quality down when frames come late. If two smaller pictures come no faster, something else holds the rate, a low power mode for one: then the larger picture returns and stays. */
  private govern(ms: number): void {
    if (!this.auto || document.hidden || ms > 1000) return; this.ms.push(ms); const span = this.ms.reduce((a, b) => a + b, 0); if (span < 1600 || this.ms.length < 6) return;
    const s = [...this.ms].sort((a, b) => a - b), m = s[Math.floor(s.length / 2)]!, n = this.e.tier, last = TIERS.length - 1, q = this.trial; this.ms = [];
    if (q && m < q.ms * 0.8) this.trial = null; else if (q && (q.n > 1 || n === last)) { this.e.setTier(q.tier); this.trial = null; this.held = m; return; }
    if (m > 27 && m > this.held * 1.4 && n < last) { this.trial = this.trial ? { ...this.trial, n: this.trial.n + 1 } : { tier: n, ms: m, n: 1 }; this.e.setTier(Math.min(last, n + (m > 90 ? 3 : m > 48 ? 2 : 1))); }
    else if (m > 66 && !this.warned) { this.warned = true; this.ui.toast(`This machine draws only ${Math.round(1000 / m)} frames a second, even with a smaller picture. Hardware acceleration may be switched off in the browser.`, 9000); }
  }

  private frame(dt: number): void {
    const e = this.e, st = e.stage; const v = this.roam ? this.free.step(dt) : this.view(); e.look(v, this.roam || this.calm ? 0 : 1, this.live);
    const on = this.steer && this.pointer; this.hold = Math.min(1, Math.max(0, this.hold + (on ? dt * 2.2 : -dt * 1.1))); if (on) { const c = e.cam; c.updateMatrixWorld(); const d = this.v3.set((this.pointer!.x / innerWidth) * 2 - 1, 1 - (this.pointer!.y / innerHeight) * 2, 0.5).unproject(c).sub(c.position).normalize(), p = land([c.position.x, c.position.y, c.position.z], [d.x, d.y, d.z]), k = 1 - Math.exp(-dt * 9); this.aim = [0, 1, 2].map((i) => this.aim[i]! + (p[i]! - this.aim[i]!) * k) as V3; } st.rig.hold = this.hold > 0 ? { p: this.aim, k: this.hold, c: C3.gold! } : null;
    st.write = this.written && this.live - this.writeAt < 16 ? { a: this.live - this.writeAt } : null; const n = e.cut.piece(this.t), join = n === this.piece + 1 && this.state === 'playing' && (this.roam || this.wide); this.piece = n;
    if (join) { st.update(e.cut.before(n), this.live, true); e.render(); this.ui.dissolve(); } // the director cuts on the joins of the medley; a camera that stays put sees one evening melt into the next
    st.update(this.titled ? e.cut.poster : e.cut.show(this.state === 'ended' ? this.end + this.live - this.over : this.t), this.live, this.started || this.titled); e.render(); // after the end the evening goes on: they wave, it snows
    if (this.state === 'idle') { const s = S.uSat.value, p = this.v3.copy(s).multiplyScalar(1000).add(e.cam.position).project(e.cam); this.ui.hint(((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight, this.roam && p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98); }
    if (this.state === 'playing') { let i = 0; this.acts.forEach((s, k) => { if (this.t >= s) i = k; }); const age = this.t - this.acts[i]!; this.ui.caption(age > 0.8 && age < 7.6 ? ACTS[i]! : null); } else this.ui.caption(null);
  }
}
