import '@fontsource/brygada-1918/500.css';
import '@fontsource/brygada-1918/500-italic.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';
import '@fontsource/lobster/400.css';
import './style.css';

const q = new URLSearchParams(location.search);
/** ?still&t=90 draws single frames without the interface, t in seconds of the whole evening: this is how preview.png is made. */
async function still(): Promise<void> {
  const { Engine } = await import('./engine'), canvas = document.createElement('canvas'); document.querySelector('#app')!.append(canvas); document.querySelector<HTMLElement>('advent-badge')!.hidden = q.has('clean');
  const e = new Engine(canvas); await e.load(q.get('say') ?? 'Wesołych Świąt', 'Wesołych Świąt', () => undefined); e.setTier(Number(q.get('tier') ?? 1));
  const cam = q.get('cam')?.split(',').map(Number), draw = (t: number) => { e.stage.update(t, t, t > 0); if (cam) e.look({ p: [cam[0]!, cam[1]!, cam[2]!], q: [cam[3]!, cam[4]!, cam[5]!], fov: cam[6] ?? 60, roll: 0 }); else e.look(e.director.at(t), 1, t); e.render(); };
  Object.assign(window, { engine: e, draw }); draw(Number(q.get('t') ?? 0)); document.title = 'ready';
}
async function show(): Promise<void> { const { App } = await import('./app'); await new App().run(); }
(q.has('still') ? still() : show()).catch((e: unknown) => {
  console.error(e); document.title = 'Dancing lights: failed'; const m = document.createElement('p'); m.className = 'fail'; m.setAttribute('role', 'alert'); m.textContent = `The show cannot start: ${e instanceof Error ? e.message : String(e)}`; document.querySelector('.veil')?.remove(); document.body.style.background = '#0a0e1a url(./preview.png) center / cover'; document.body.append(m);
});
