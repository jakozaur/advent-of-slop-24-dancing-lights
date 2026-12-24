import * as THREE from 'three';
import { Pipeline, type Quality } from './gl/pipeline';
import { Lights } from './gl/lights';
import { makeNoise } from './gl/shared';
import { loadCity, setTerrain, type V3 } from './world/site';
import { addHeights, groundHeights } from './world/heights';
import { makeCity, makeTownLights } from './world/city';
import { makeGround } from './world/ground';
import { makeSky } from './world/sky';
import { FEATURES, makeCastle } from './world/castle';
import { facadeMap, motifAtlas } from './world/motifs';
import { PJ } from './world/projection';
import { lampList, makeProps, signTexture } from './world/props';
import { makePerformers } from './world/performers';
import { makeCrowd, type Crowd } from './world/crowd';
import { Drones } from './fx/drones';
import { makePaper, makeSnow, makeSparks } from './fx/particles';
import { Clock, loadScore } from './show/score';
import { Cut } from './show/cut';
import { Stage } from './show/stage';
import { Director, type View } from './show/camera';

/** Picture quality, best first. mp: how many million pixels are drawn at most, people: size of the crowd. */
export interface Tier extends Quality { mp: number; people: number; snow: number }
export const TIERS: Tier[] = [
  { mp: 5, scale: 1, samples: 4, light: 2, refl: 2, people: 2300, snow: 7000 }, { mp: 3.7, scale: 1, samples: 4, light: 2, refl: 2, people: 2300, snow: 6000 }, { mp: 2.1, scale: 1, samples: 0, light: 2, refl: 3, people: 1700, snow: 4000 },
  { mp: 1, scale: 1, samples: 0, light: 2, refl: 3, people: 1200, snow: 2500 }, { mp: 0.55, scale: 1, samples: 0, light: 3, refl: 4, people: 800, snow: 1500 }, { mp: 0.28, scale: 1, samples: 0, light: 3, refl: 4, people: 500, snow: 900 },
];

/** The lettering in the sky. Without its file the words fly in a serif. */
export const lettering = (text: string): Promise<unknown> => document.fonts.load('190px Lobster', text).catch((e: unknown) => console.warn(`font: Lobster did not load, the words are drawn in a serif (${e instanceof Error ? e.message : String(e)})`));

export class Engine {
  readonly renderer: THREE.WebGLRenderer; readonly pipe: Pipeline; readonly lights = new Lights(); readonly cam = new THREE.PerspectiveCamera(60, 1, 0.3, 40000);
  clock!: Clock; cut!: Cut; stage!: Stage; director!: Director; drones!: Drones; private crowd!: Crowd; private snow!: THREE.Points; private air = 1; tier = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    let r: THREE.WebGLRenderer; try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { throw new Error(`WebGL 2 is not available in this browser (${e instanceof Error ? e.message : String(e)})`); }
    if (!r.getContext().getExtension('EXT_color_buffer_float') && !r.getContext().getExtension('EXT_color_buffer_half_float')) throw new Error('this graphics driver cannot draw to floating-point textures, which the light simulation needs');
    r.debug.checkShaderErrors = import.meta.env.DEV; r.debug.onShaderError = (gl, prog, vs, fs) => { throw new Error(`shader: ${gl.getProgramInfoLog(prog) ?? ''} ${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''}`.trim()); }; this.renderer = r; this.pipe = new Pipeline(r, this.lights);
  }

  /** False if the words draw nothing; the greeting flies instead. */
  async load(say: string, greeting: string, step: (done: number, what: string) => void): Promise<boolean> {
    const yieldTo = () => new Promise<void>((r) => setTimeout(r, 0)); step(0.05, 'the town');
    const [city, score, mask] = await Promise.all([loadCity('./data/city.dat'), loadScore('./score.json'), new THREE.TextureLoader().loadAsync('./data/ground.png').catch(() => { throw new Error('paving map: ./data/ground.png did not load'); }), lettering(`Bielsko-Biała ${greeting} ${say}`)]);
    step(0.4, 'the castle'); await yieldTo(); setTerrain(city); makeNoise(); groundHeights(); const p = this.pipe, town = makeCity(city), castle = makeCastle(city); addHeights((town[0] as THREE.Mesh).geometry); addHeights(castle.geometry); PJ.uMap.value = facadeMap(FEATURES); PJ.uMotif.value = motifAtlas();
    step(0.6, 'the square'); await yieldTo(); const sky = makeSky(city), props = makeProps(city, signTexture('Bielsko-Biała')); this.crowd = makeCrowd(TIERS[0]!.people);
    step(0.8, 'the lamps'); await yieldTo(); this.clock = new Clock(score); this.cut = new Cut(this.clock); this.stage = new Stage(this.clock, this.lights, lampList(city)); this.director = new Director(this.clock, (b) => this.stage.car(b)); this.drones = new Drones(); this.drones.build(this.crowd.hands); const ok = this.drones.text(say); if (!ok) { console.warn(`words: ${JSON.stringify(say)} draws nothing, the greeting flies instead`); this.drones.text(greeting); } this.snow = makeSnow();
    p.main.add(sky.sky, ...makeGround(mask), ...town, castle, props[0]!, this.crowd.people, this.crowd.mirror, this.stage.rig.mesh, ...makePerformers()); p.fx.add(sky.stars, sky.star, makeTownLights(city), ...props.slice(1), this.crowd.candles, this.crowd.bands, this.drones.points, this.stage.rig.lens, makeSparks(), makePaper(), this.snow); step(1, 'ready'); return ok;
  }

  setTier(i: number): void { this.tier = Math.max(0, Math.min(TIERS.length - 1, i)); const q = TIERS[this.tier]!, n = Math.min(q.people, this.crowd.count); (this.crowd.people.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.crowd.mirror.visible = this.tier < 3; this.crowd.candles.geometry.setDrawRange(0, n); this.crowd.bands.geometry.setDrawRange(0, n); this.snow.geometry.setDrawRange(0, q.snow); this.resize(); }
  /** Device pixels per CSS pixel at tier i. */
  private ratio(i: number): number { return Math.min(devicePixelRatio || 1, 2, Math.sqrt((TIERS[i]!.mp * 1e6) / (innerWidth * innerHeight))); }
  resize(): void { const w = innerWidth, h = innerHeight, d = this.ratio(this.tier); this.renderer.setPixelRatio(d); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.pipe.resize(Math.round(w * d), Math.round(h * d), TIERS[this.tier]!); }

  /** Draw a heavy moment a few times on two of the tiers and pick the one this machine can hold at 60 frames a second. */
  choose(): number {
    const gl = this.renderer.getContext(), px = new Uint8Array(4), ms = (tier: number): number => { this.setTier(tier); this.stage.update(200, 0, true); this.look(this.director.wide(0.78)); const go = (n: number) => { for (let i = 0; i < n; i++) this.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; go(1); const t = performance.now(); go(3); return (performance.now() - t) / 3; };
    const low = ms(5); if (low > 20) return 5; if (low > 11) return 4; const mid = ms(2), area = (i: number) => this.ratio(i) ** 2, est = (i: number) => mid * Math.max(1, (area(i) / area(2)) * 1.15); return mid > 13 ? 3 : est(1) > 11 ? 2 : devicePixelRatio > 1.2 && est(0) < 9 ? 0 : 1;
  }

  /** Aim the camera. Shots are framed for 16:9; narrower windows open the lens so the sides are not lost. */
  look(v: View, shake = 0, t = 0): void {
    this.air = v.air ?? 1; const c = this.cam, a = c.aspect, k = Math.tan((v.fov * Math.PI) / 360), want = (k * 16) / 9 * 0.56, f = Math.max(k, Math.min(want / a, 1.35)); c.fov = (Math.atan(f) * 360) / Math.PI; c.position.set(...v.p); c.up.set(0, 1, 0); const q: V3 = [...v.q]; if (Math.abs(v.p[0] - q[0]) + Math.abs(v.p[2] - q[2]) < 0.05) c.up.set(0, 0, 1);
    if (shake) { const s = shake * 0.004 * Math.hypot(q[0] - v.p[0], q[1] - v.p[1], q[2] - v.p[2]); q[0] += s * (Math.sin(t * 0.9) + 0.5 * Math.sin(t * 2.1 + 1)); q[1] += s * (Math.sin(t * 1.1 + 2) * 0.8 + 0.4 * Math.sin(t * 2.7)); }
    c.lookAt(...q); if (v.roll) c.rotateZ(v.roll); c.updateProjectionMatrix();
  }
  render(): void { const g = this.stage.grade; this.pipe.render(this.cam, { ...g, haze: g.haze * this.air }); }
}
