import type { SectionId } from './show/score';

/** Words on the page. */
export interface Act { id: SectionId; short: string; title: string; carol: string; line: string }
export const ACTS: Act[] = [
  { id: 'prolog', short: 'Star', title: 'The first star', carol: 'Pierwsza gwiazdka', line: 'The street lamps go out, ring by ring.' },
  { id: 'kujawiak', short: 'Kujawiak', title: 'I. Kujawiak', carol: 'Lulajże, Jezuniu', line: 'A lullaby. Candles are lit from hand to hand, and the castle is woven in light: this was a town of weavers.' },
  { id: 'krakowiak', short: 'Krakowiak', title: 'II. Krakowiak', carol: 'Przybieżeli do Betlejem', line: 'Flowered skirts, peacock feathers, and a Maluch bringing the tree. The little Fiat was built in this town.' },
  { id: 'oberek', short: 'Oberek', title: 'III. Oberek', carol: 'Dzisiaj w Betlejem', line: 'Striped wool from Łowicz. One full turn in every bar, faster and faster.' },
  { id: 'polonez', short: 'Polonez', title: 'IV. Polonez', carol: 'Bóg się rodzi', line: 'A carol to the tune of a polonaise. The drones gather into a star, and it begins to snow.' },
  { id: 'epilog', short: 'Snow', title: '', carol: '', line: '' },
];
export const SEATS = [
  { key: '0', name: 'Director’s cut' }, { key: '1', name: 'In the crowd' }, { key: '2', name: 'On the dance floor' }, { key: '3', name: 'Castle balcony' }, { key: '4', name: 'Castle tower' }, { key: '5', name: 'Above the roofs' },
] as const;

const icon = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  play: icon('<path class="f" d="M7 4.5v15l12.5-7.5z"/>'), pause: icon('<path class="f" d="M6.5 5h3.6v14H6.5zM13.9 5h3.6v14h-3.6z"/>'), again: icon('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.2 3.8l.5 4.3 4.3-.5"/>'),
  cam: icon('<path d="M3.5 7.5h11v9h-11zM14.5 10.6l6-3.1v9l-6-3.1z"/>'), beam: icon('<path d="M9.3 20.5h5.4M12 20.5v-3.2M9.4 13.7l-5-9.2M14.6 13.7l5-9.2M12 12.6V3.5"/><circle cx="12" cy="15.4" r="2.1"/>'),
  pen: icon('<path d="M4 20l1.1-4.4L16.3 4.4a1.9 1.9 0 0 1 2.7 0l.6.6a1.9 1.9 0 0 1 0 2.7L8.4 18.9z"/><path d="M14.4 6.3l3.3 3.3"/>'), on: icon('<path d="M4 9.5v5h3.4l4.6 4V5.5l-4.6 4zM15.6 9a4.2 4.2 0 0 1 0 6M18.2 6.4a8 8 0 0 1 0 11.2"/>'),
  off: icon('<path d="M4 9.5v5h3.4l4.6 4V5.5l-4.6 4zM16 9.7l4.6 4.6M20.6 9.7L16 14.3"/>'), full: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), info: icon('<circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.4M12 7.6v.2"/>'), x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
};

/** One line of at most n characters; an emoji counts as one and is never cut in half. */
export const clip = (s: string, n: number): string => [...s.trim().replace(/\s+/g, ' ')].slice(0, n).join('');

export interface Hooks {
  start(): void; toggle(): void; seek(t: number): void; seat(i: number): void; roam(): void; steer(on: boolean): void; say(text: string): void; silent(): void; mute(on: boolean): void; replay(): void; quality(q: string): void; calm(on: boolean): void;
}

export class UI {
  readonly root = document.querySelector<HTMLElement>('#app')!; readonly canvas = document.createElement('canvas'); private ghost = document.createElement('canvas'); readonly star: HTMLButtonElement;
  private el: Record<string, HTMLElement> = {}; private range!: HTMLInputElement; private segs: HTMLElement[] = []; private spans: [number, number][] = []; private quietAt = 0; private toastTimer = 0; private actShown = ''; private open: string | null = null; private back: HTMLElement | null = null; private onBar = false; private waited = '';

  constructor(private h: Hooks, private maxWords: number) {
    if (!this.root) throw new Error('page: #app is missing from index.html');
    this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', 'Three-dimensional view of plac Chrobrego in Bielsko-Biała, with the castle, the Christmas tree, dancers and a crowd. Drag to look round.'); this.canvas.setAttribute('role', 'img'); this.ghost.className = 'ghost'; this.ghost.hidden = true; this.root.append(this.canvas, this.ghost);
    const box = document.createElement('div'); box.innerHTML = `
<div class="shade"></div>
<section class="intro" data-r="intro">
  <h1>Dancing lights</h1>
  <p class="place">Plac Chrobrego, Bielsko-Biała. Christmas Eve 2026, 4.24 in the afternoon.</p>
  <p class="lede">In Poland the evening begins when somebody spots the first star. Light it, and the square under the castle answers with four carols, danced by lamps, drones and people.</p>
  <div class="row"><button class="btn go" data-r="go" disabled>Light the first star</button><button class="btn" data-r="look" disabled>Look around first</button></div>
  <p class="fine">Ninety seconds, with sound and quickly changing light. <label><input type="checkbox" data-calm> Calm: one slow camera, no pulsing</label></p>
</section>
<button class="starhint" data-r="star" aria-label="Light the first star" hidden><span>the first star</span></button>
<div class="act" data-r="act" aria-live="polite"></div>
<div class="after" data-r="after" hidden><p>Merry Christmas from <span>Bielsko-Biała.</span></p><div class="row"><button class="btn go" data-r="again">Play again</button><button class="btn" data-r="own">Write in the sky</button><button class="btn" data-r="walk">Walk around</button></div></div>
<div class="bar" data-r="bar" hidden>
  <div class="line" data-r="line"><input type="range" min="0" step="0.1" aria-label="Position in the show" data-r="range"></div>
  <div class="tools">
    <button class="tool" data-r="play" aria-label="Pause">${I.pause}</button><span class="time" data-r="time"></span><span class="gap"></span>
    <button class="tool" data-r="cam" aria-expanded="false" aria-label="Camera" title="Camera">${I.cam}<span class="t">Camera</span></button>
    <button class="tool" data-r="steer" aria-pressed="false" aria-label="Steer the lights" title="Steer the lights (L)">${I.beam}<span class="t">Steer the lights</span></button>
    <button class="tool" data-r="pen" aria-expanded="false" aria-label="Write in the sky" title="Write in the sky">${I.pen}<span class="t">Write in the sky</span></button>
    <button class="tool" data-r="mute" aria-pressed="false" aria-label="Mute" title="Sound (M)">${I.on}</button>
    <button class="tool" data-r="full" aria-label="Full screen" title="Full screen (F)">${I.full}</button>
    <button class="tool" data-r="info" aria-label="About this show" title="About this show">${I.info}</button>
  </div>
</div>
<div class="pop" data-r="pop-cam" hidden><h2>Camera</h2>${SEATS.map((s, i) => `<button class="pick" data-seat="${i}" aria-pressed="${i === 0}">${s.name}<kbd>${s.key}</kbd></button>`).join('')}<p class="keys">Drag to look round. Move with W A S D or the arrow keys, up and down with E and Q, faster with Shift.</p><p class="touch">Drag to look round, pinch to move.</p></div>
<div class="pop" data-r="pop-pen" hidden><h2>Write in the sky</h2><form data-r="words"><input type="text" maxlength="${maxWords}" autocomplete="off" spellcheck="false" aria-label="Words for the drones to write" data-r="text"><div class="row"><button class="btn go" type="submit">Fly it</button><button class="btn" type="button" data-r="copy">Copy a link with these words</button></div></form><p>3,072 drones write it over the castle now, and again at the end of the show.</p></div>
<button class="btn back" data-r="back" hidden>Back to the show</button>
<div class="toast" data-r="toast" role="status"></div>
<div class="wait" data-r="wait" role="status" hidden>Waiting for the soundtrack to load. <button class="btn" data-r="silent" hidden>Go on without sound</button></div>
<div class="fail" data-r="fail" role="alert" hidden></div>
<dialog data-r="dlg" aria-labelledby="credits-title"><div class="credits" data-r="credits"></div></dialog>
<div class="veil" data-r="veil"><p data-r="step">Setting up</p><i data-r="load"></i></div>`;
    this.root.append(...box.children); this.root.querySelectorAll<HTMLElement>('[data-r]').forEach((e) => { this.el[e.dataset.r!] = e; }); this.star = this.el.star as HTMLButtonElement; this.range = this.el.range as HTMLInputElement;
    const on = (k: string, f: () => void) => this.el[k]!.addEventListener('click', f);
    on('go', () => h.start()); on('star', () => h.start()); on('look', () => h.roam()); on('back', () => h.seat(0)); on('play', () => h.toggle()); on('again', () => h.replay()); on('walk', () => h.roam()); on('own', () => this.popup('pen', 'own')); on('silent', () => h.silent()); on('cam', () => this.popup('cam')); on('pen', () => this.popup('pen')); on('steer', () => h.steer(this.el.steer!.getAttribute('aria-pressed') !== 'true')); on('mute', () => h.mute(this.el.mute!.getAttribute('aria-pressed') !== 'true')); on('full', () => this.fullscreen()); on('info', () => this.about()); on('copy', () => void this.copyLink());
    this.root.querySelectorAll<HTMLElement>('[data-seat]').forEach((b) => b.addEventListener('click', () => { h.seat(Number(b.dataset.seat)); this.popup(null); }));
    this.el.words!.addEventListener('submit', (e) => { e.preventDefault(); const v = this.words(); if (!v) { this.toast('Type a few words first.'); return; } h.say(v); this.popup(null); });
    this.range.addEventListener('input', () => h.seek(Number(this.range.value))); for (const k of ['pointerdown', 'keydown', 'focusin', 'wheel']) addEventListener(k, () => this.wake(), { passive: true });
    // browsers report a move when the page changes under a still pointer: that one does not count
    let px = -1, py = -1; addEventListener('pointermove', (e) => { if (e.clientX === px && e.clientY === py) return; px = e.clientX; py = e.clientY; this.onBar = e.pointerType === 'mouse' && this.el.bar!.contains(e.target as Node); this.wake(); }, { passive: true }); document.documentElement.addEventListener('pointerleave', () => { this.onBar = false; });
    this.root.addEventListener('change', (e) => { const c = e.target as HTMLInputElement; if (c.matches('[data-calm]')) h.calm(c.checked); }); const dlg = this.el.dlg as HTMLDialogElement; dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.addEventListener('fullscreenchange', () => this.el.full!.setAttribute('aria-pressed', String(!!document.fullscreenElement))); if (!document.documentElement.requestFullscreen) this.el.full!.hidden = true;
  }

  progress(f: number, what: string): void { this.el.load!.style.setProperty('--f', String(f)); this.el.step!.textContent = f < 1 ? `Setting up ${what}` : 'Ready'; }
  ready(text: string): void { this.el.veil!.classList.add('gone'); for (const k of ['go', 'look']) (this.el[k] as HTMLButtonElement).disabled = false; this.star.hidden = false; (this.el.text as HTMLInputElement).value = text; }
  timeline(acts: { act: Act; t0: number; t1: number }[], end: number): void {
    this.range.max = String(end); this.spans = acts.map((a) => [a.t0, a.t1]); acts.forEach((a, i) => { const s = document.createElement('span'); s.className = i > acts.length / 2 ? 'seg late' : 'seg'; s.style.flex = `${a.t1 - a.t0} 1 0`; s.innerHTML = `<em></em><u></u>`; s.firstElementChild!.textContent = a.act.short; this.el.line!.insertBefore(s, this.range); this.segs.push(s); });
  }
  private clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  private lastT = -1;
  tick(t: number, end: number, now: number, busy: boolean): void {
    if (Math.abs(t - this.lastT) > 0.08 || (t === end && t !== this.lastT)) { this.lastT = t; let cur = 0; this.spans.forEach(([a, b], i) => { this.segs[i]!.style.setProperty('--f', String(Math.min(1, Math.max(0, (t - a) / (b - a))))); if (t >= a) cur = i; }); this.segs.forEach((s, i) => s.classList.toggle('now', i === cur)); this.el.time!.innerHTML = `${this.clock(t)}<i> / ${this.clock(end)}</i>`; this.range.value = String(t); this.range.setAttribute('aria-valuetext', `${ACTS[cur]!.short}, ${this.clock(t)} of ${this.clock(end)}`); }
    if (document.activeElement === document.body && this.root.dataset.state !== 'idle') this.canvas.focus({ preventScroll: true }); // the button in use went away
    this.root.classList.toggle('quiet', busy && !this.open && !(this.el.dlg as HTMLDialogElement).open && now - this.quietAt > 2600 && !this.onBar && !this.el.bar!.querySelector(':focus-visible'));
  }
  wake(): void { this.quietAt = performance.now(); }
  state(s: 'idle' | 'playing' | 'paused' | 'ended'): void {
    if (this.root.dataset.state === 'idle' && s !== 'idle') { this.root.classList.add('fresh'); setTimeout(() => this.root.classList.remove('fresh'), 700); } // the second half of a double click must not land on the seek bar
    this.root.dataset.state = s; this.el.bar!.hidden = s === 'idle'; this.el.after!.hidden = s !== 'ended'; const p = this.el.play!; p.innerHTML = s === 'playing' ? I.pause : s === 'ended' ? I.again : I.play; p.setAttribute('aria-label', s === 'playing' ? 'Pause' : s === 'ended' ? 'Play again' : 'Play'); this.wake(); if (s !== 'idle') this.star.hidden = true;
  }
  roaming(on: boolean): void { this.root.classList.toggle('roam', on); this.el.back!.hidden = !on || this.root.dataset.state === 'idle'; if (on) { this.el.bar!.hidden = false; this.el.after!.hidden = true; } }
  seat(i: number): void { this.root.querySelectorAll<HTMLElement>('[data-seat]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.seat) === i))); }
  steering(on: boolean): void { this.el.steer!.setAttribute('aria-pressed', String(on)); this.root.classList.toggle('steer', on); }
  muted(on: boolean): void { const m = this.el.mute!; m.setAttribute('aria-pressed', String(on)); m.innerHTML = on ? I.off : I.on; }
  caption(a: Act | null): void { const k = a?.title ? a.id : ''; if (k === this.actShown) return; this.actShown = k; const e = this.el.act!; if (k) { e.innerHTML = '<b></b><i lang="pl"></i><span></span>'; e.children[0]!.textContent = a!.title; e.children[1]!.textContent = a!.carol; e.children[2]!.textContent = a!.line; } e.classList.toggle('on', !!k); }
  calm(on: boolean): void { this.root.querySelectorAll<HTMLInputElement>('[data-calm]').forEach((c) => { c.checked = on; }); }
  /** Seconds the show has been waiting for its sound, 0 for not at all. */
  waiting(s: number): void { const k = s > 8 ? 'long' : s > 1.2 ? 'yes' : ''; if (k === this.waited) return; this.waited = k; this.el.wait!.hidden = !k; this.el.silent!.hidden = k !== 'long'; }
  /** Hold the picture just drawn and let it fade over the ones that follow. */
  dissolve(): void { const g = this.ghost; g.getAnimations().forEach((a) => a.cancel()); g.width = this.canvas.width; g.height = this.canvas.height; g.getContext('2d')!.drawImage(this.canvas, 0, 0); g.hidden = false; g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, easing: 'ease-in-out' }).onfinish = () => { g.hidden = true; }; }
  toast(msg: string, ms = 3200): void { const e = this.el.toast!; e.textContent = msg; e.classList.add('on'); clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => e.classList.remove('on'), ms); }
  /** Something is broken: say what, and leave it on the screen. */
  fail(what: string, detail: string): void { const e = this.el.fail!; e.hidden = false; e.innerHTML = '<b></b><span></span>'; e.children[0]!.textContent = what; e.children[1]!.textContent = detail; console.error(`${what} ${detail}`); }
  mended(): void { this.el.fail!.hidden = true; }
  words(): string { return clip((this.el.text as HTMLInputElement).value, this.maxWords); }
  popup(k: 'cam' | 'pen' | null, from: string | null = k): void { const was = this.open; this.open = was === k ? null : k; if (this.open) { const o = this.el[from!]!; this.back = o.matches(':focus-visible') ? o : this.canvas; } for (const p of ['cam', 'pen']) { this.el[`pop-${p}`]!.hidden = this.open !== p; this.el[p]!.setAttribute('aria-expanded', String(this.open === p)); } if (this.open === 'pen') { const t = this.el.text as HTMLInputElement; t.focus(); t.select(); } else if (this.open === 'cam') this.root.querySelector<HTMLElement>('[data-seat]')!.focus(); else if (was) { this.back?.focus({ preventScroll: true }); this.back = null; } this.wake(); }
  get popped(): boolean { return this.open !== null; }
  /** Put the ring over the star. */
  hint(x: number, y: number, seen: boolean): void { this.star.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.star.style.visibility = seen ? '' : 'hidden'; this.star.classList.toggle('flip', x > innerWidth * 0.62); }
  fullscreen(): void { const go = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); go.catch((e: unknown) => this.toast(`Full screen was refused: ${e instanceof Error ? e.message : String(e)}`)); }
  private async copyLink(): Promise<void> { const v = this.words(); if (!v) { this.toast('Type a few words first.'); return; } const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('say', v); try { await navigator.clipboard.writeText(u.href); this.toast('Link copied. It opens the show with these words at the end.'); } catch { this.toast(u.href, 12000); } }
  about(html?: string): void { const d = this.el.dlg as HTMLDialogElement; if (html !== undefined) { this.el.credits!.innerHTML = html; return; } d.showModal(); d.scrollTop = 0; }
  closeAbout(): void { (this.el.dlg as HTMLDialogElement).close(); }
  static readonly closeIcon = I.x;
}
