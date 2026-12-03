// The prologue's sound: a child's music box that later winds down wrong, a bedroom
// clock, stone that shifts only while the eyes are shut, a heartbeat that climbs,
// and one breath of total silence before the last card. Recordings from /assets
// where they exist; everything else is synthesized, so it plays either way.

import { heartbeat } from './audio';
import { decode } from './recordings';

const RECORDINGS = ['music-dark', 'music-vigil', 'music-reveal', 'stone-shift-a', 'stone-shift-b', 'fx-clock-tick', 'breath-calm', 'fx-strepitus'] as const;
type Recording = (typeof RECORDINGS)[number];

export type PrologueMood = {
  /** The lullaby: 0 silent, 1 as remembered, 2 winding down and out of tune. */
  box?: 0 | 1 | 2;
  /** The clock in the bedroom. */
  tick?: boolean;
  /** Someone breathing in the dark, close. */
  breath?: boolean;
  /** A recorded drone under everything. */
  bed?: 'dark' | 'vigil' | null;
  /** Heartbeats per minute; 0 for none. */
  heart?: number;
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** An original lullaby in D, its one E flat a little wrong. [midi, beats]; 0 is a rest. */
const LULLABY: [number, number][] = [
  [81, 1], [77, 0.5], [74, 0.5], [76, 1], [77, 0.5], [74, 1.5],
  [81, 1], [77, 0.5], [74, 0.5], [72, 2], [0, 1],
  [70, 1], [74, 0.5], [77, 0.5], [76, 1], [75, 0.5], [74, 1.5],
  [69, 1], [72, 0.5], [70, 0.5], [74, 2.5], [0, 1.5],
];
const BEAT_SECONDS = 0.44;
const BED_LEVEL = { dark: 0.3, vigil: 0.34 };
const MASTER_LEVEL = 0.85;

export class PrologueScore {
  private readonly ctx: AudioContext;
  private readonly out: GainNode;
  /** Music, beds, clock, breath and heart: what the silence before the last card takes away. */
  private readonly music: GainNode;
  private readonly box: GainNode;
  private readonly reverb: ConvolverNode;
  private readonly wet: GainNode;
  private readonly noise: AudioBuffer;
  private readonly files = new Map<Recording, AudioBuffer>();
  private readonly mood: Required<PrologueMood> = { box: 0, tick: false, breath: false, bed: null, heart: 0 };
  private readonly beds = new Map<string, { gain: GainNode; source: AudioBufferSourceNode }>();
  private readonly timer: number;
  private note = 0;
  private nextNote = 0;
  private nextTick = 0;
  private tock = false;
  private nextBeat = 0;
  /** 1 as remembered; falls toward 0 as the box winds down. */
  private wind = 1;
  private stone = 0;
  private closed = false;
  private seed = 2007;

  constructor(muted: boolean) {
    const c = (this.ctx = new AudioContext());
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 6;
    limiter.connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = muted ? 0 : MASTER_LEVEL;
    this.out.connect(limiter);
    // A long, dark room: memory rather than a real space.
    this.reverb = c.createConvolver();
    const impulse = c.createBuffer(2, Math.floor(c.sampleRate * 5), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      let smooth = 0;
      for (let i = 0; i < d.length; i++) {
        smooth = smooth * 0.7 + (this.random() * 2 - 1) * 0.3;
        d[i] = smooth * Math.pow(1 - i / d.length, 2.6);
      }
    }
    this.reverb.buffer = impulse;
    const wet = (this.wet = c.createGain());
    wet.gain.value = 0.5;
    this.reverb.connect(wet);
    wet.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = this.random() * 2 - 1;
    this.music = c.createGain();
    this.music.connect(this.out);
    // The music box sits far back in the reverb, softened like something remembered.
    this.box = c.createGain();
    const warm = c.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 4200;
    const send = c.createGain();
    send.gain.value = 0.85;
    this.box.connect(warm);
    warm.connect(this.music);
    warm.connect(send);
    send.connect(this.reverb);
    void this.load();
    this.timer = window.setInterval(() => this.schedule(), 50);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** False until a click or key lets the browser play sound. */
  get running(): boolean {
    return this.ctx.state === 'running';
  }

  /** Call from inside a click or key handler: browsers only start audio on a gesture. */
  unlock(): void {
    if (!this.closed && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  set(change: PrologueMood): void {
    const t = this.ctx.currentTime;
    if (change.box !== undefined && change.box !== this.mood.box) {
      if (change.box && !this.mood.box) {
        this.note = 0;
        this.nextNote = t + 0.35;
      }
      this.wind = change.box === 2 ? 0.9 : 1;
    }
    if (change.tick && !this.mood.tick) this.nextTick = t + 0.2;
    if (change.heart && !this.mood.heart) this.nextBeat = t + 0.3;
    if (change.breath !== undefined && change.breath !== this.mood.breath) this.loopBed('breath', change.breath ? 'breath-calm' : null, 0.07, 2);
    if (change.bed !== undefined && change.bed !== this.mood.bed) {
      for (const key of ['dark', 'vigil'] as const) if (key !== change.bed) this.loopBed(key, null, 0, 2.5);
      if (change.bed) this.loopBed(change.bed, change.bed === 'dark' ? 'music-dark' : 'music-vigil', BED_LEVEL[change.bed], 3);
    }
    Object.assign(this.mood, change);
  }

  /** The lids close. If the angel moved meanwhile, stone shifts: louder, brighter and more central the nearer it now stands. */
  blink(moved: { pan: number; near: number; first: boolean } | null): void {
    const c = this.ctx, t = c.currentTime;
    this.noiseHit(t, 0.17, 'bandpass', 900, 0.03, this.out);
    if (!moved) return;
    const name: Recording = this.stone++ % 2 ? 'stone-shift-a' : 'stone-shift-b';
    const buffer = this.files.get(name);
    const level = 0.12 + moved.near * 0.5;
    const pan = c.createStereoPanner(), lp = c.createBiquadFilter(), gain = c.createGain(), send = c.createGain();
    pan.pan.value = Math.max(-0.9, Math.min(0.9, moved.pan));
    lp.type = 'lowpass';
    lp.frequency.value = 700 + moved.near * moved.near * 7000;
    gain.gain.value = level;
    send.gain.value = 0.5 - moved.near * 0.3;
    lp.connect(gain);
    gain.connect(pan);
    pan.connect(this.out);
    gain.connect(send);
    send.connect(this.reverb);
    if (buffer) {
      const source = c.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 0.84 + moved.near * 0.14;
      source.connect(lp);
      source.start(t + 0.05);
      source.onended = () => [source, lp, gain, pan, send].forEach((node) => node.disconnect());
    } else this.noiseHit(t + 0.05, 0.6, 'bandpass', 340, level, lp);
    // Its first appearance: a pressure in the room, felt more than heard.
    if (moved.first) this.sine(41, t, 3.2, 0.14, this.out, 38);
  }

  /** The cold realization that a statue is gone, `delay` seconds from now. */
  reveal(delay: number): void {
    const t = this.ctx.currentTime + delay;
    if (!this.play('music-reveal', t, 0.55, this.music, true)) this.sine(46, t, 2, 0.08, this.music, 37);
  }

  /** Everything stops at once. The lids close on nothing at all. */
  silence(): void {
    const t = this.ctx.currentTime;
    this.set({ box: 0, tick: false, breath: false, heart: 0, bed: null });
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(0, t, 0.015);
    // The room's tail too: a true silence, not an echo of the card before.
    this.wet.gain.cancelScheduledValues(t);
    this.wet.gain.setTargetAtTime(0, t, 0.05);
  }

  /** The last card: one blow, the stone right in front of you, then a low drone holding. */
  impact(): void {
    const c = this.ctx, t = c.currentTime;
    this.wet.gain.cancelScheduledValues(t);
    this.wet.gain.setValueAtTime(0.5, t);
    if (!this.play('fx-strepitus', t, 0.5, this.out, true, 2600)) this.noiseHit(t, 2.2, 'lowpass', 900, 0.4, this.out);
    this.sine(58, t, 3, 0.5, this.out, 26);
    this.blink({ pan: 0, near: 1, first: false });
    // A thin glass tone as the eye in the word opens.
    this.sine(mtof(96), t + 1.3, 2.6, 0.012, this.out, mtof(95.6));
    this.music.gain.setTargetAtTime(1, t + 0.9, 0.4);
    window.setTimeout(() => this.set({ bed: 'dark' }), 900);
  }

  /** Fade out and release the device. */
  async close(fade: number): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    await new Promise((resolve) => setTimeout(resolve, fade * 1000 + 200));
    window.clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    await this.ctx.close().catch(() => undefined);
  }

  private readonly onVisibility = () => {
    if (this.closed) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  private async load() {
    await Promise.all(RECORDINGS.map(async (name) => {
      const buffer = await decode(this.ctx, name);
      if (!buffer) return;
      let peak = 0;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) for (const v of buffer.getChannelData(ch)) peak = Math.max(peak, Math.abs(v));
      const gain = 0.85 / Math.max(0.001, peak);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) { const d = buffer.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= gain; }
      this.files.set(name, buffer);
      // A drone asked for before it had decoded starts now.
      for (const key of ['dark', 'vigil'] as const) if (this.mood.bed === key && name === `music-${key}` && !this.beds.has(key)) this.loopBed(key, name, BED_LEVEL[key], 3);
      if (this.mood.breath && name === 'breath-calm' && !this.beds.has('breath')) this.loopBed('breath', name, 0.07, 2);
    }));
  }

  /** Notes, ticks and heartbeats a quarter of a second ahead of the clock. */
  private schedule() {
    if (this.closed || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, horizon = t + 0.25;
    while (this.mood.box && this.nextNote < horizon) {
      const [midi, beats] = LULLABY[this.note % LULLABY.length];
      const at = Math.max(this.nextNote, t);
      if (this.mood.box === 2) this.wind = Math.max(0.3, this.wind - 0.018);
      const slack = 1 - this.wind;
      // Winding down: slower, flatter, and now and then a tooth that does not sound.
      if (midi && !(slack > 0.35 && this.random() < 0.18)) {
        this.pling(midi, at, 0.09, (this.random() - 0.5) * 10 - slack * 110);
        if (this.note % LULLABY.length === 0 || this.note % LULLABY.length === 11) this.pling(midi - 24, at, 0.045, -slack * 110);
      }
      this.nextNote = at + beats * BEAT_SECONDS * (1 + slack * 1.6);
      this.note++;
    }
    while (this.mood.tick && this.nextTick < horizon) {
      const at = Math.max(this.nextTick, t);
      if (!this.play('fx-clock-tick', at, 0.14, this.music, false, 3200, 0.45, this.tock ? 0.93 : 1)) this.noiseHit(at, 0.03, 'bandpass', 3200, 0.05, this.music);
      this.tock = !this.tock;
      this.nextTick = at + 1;
    }
    while (this.mood.heart && this.nextBeat < horizon) {
      const at = Math.max(this.nextBeat, t), fear = Math.max(0, Math.min(1, (this.mood.heart - 58) / 78));
      heartbeat(this.ctx, this.music, at, fear);
      this.nextBeat = at + 60 / this.mood.heart;
    }
  }

  /** One tine of a music box: a bright fundamental and quick inharmonic partials. */
  private pling(midi: number, at: number, level: number, cents: number) {
    const c = this.ctx, f = mtof(midi) * Math.pow(2, cents / 1200);
    for (const [ratio, amp, decay] of [[1, 1, 2.4], [2, 0.16, 1.2], [5.4, 0.07, 0.35], [8.9, 0.03, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * ratio;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(level * amp, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      o.connect(g);
      g.connect(this.box);
      o.start(at);
      o.stop(at + decay + 0.05);
      o.onended = () => { o.disconnect(); g.disconnect(); };
    }
  }

  private play(name: Recording, at: number, level: number, destination: AudioNode, wet: boolean, lowpass = 0, pan = 0, rate = 1): boolean {
    const buffer = this.files.get(name);
    if (!buffer) return false;
    const c = this.ctx, source = c.createBufferSource(), gain = c.createGain(), nodes: AudioNode[] = [source, gain];
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    let head: AudioNode = source;
    if (lowpass) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lowpass; head.connect(lp); head = lp; nodes.push(lp); }
    if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; head.connect(p); head = p; nodes.push(p); }
    head.connect(gain);
    gain.connect(destination);
    if (wet) gain.connect(this.reverb);
    source.start(at);
    source.onended = () => nodes.forEach((node) => node.disconnect());
    return true;
  }

  /** Start or stop (`name` null) a looping recording under the music bus. */
  private loopBed(key: string, name: Recording | null, level: number, fade: number) {
    const c = this.ctx, t = c.currentTime, old = this.beds.get(key);
    if (old) {
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0, t, fade / 3);
      old.source.stop(t + fade + 1);
      this.beds.delete(key);
    }
    const buffer = name && this.files.get(name);
    if (!buffer) return;
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + fade);
    source.connect(gain);
    gain.connect(this.music);
    gain.connect(this.reverb);
    source.start(t);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    this.beds.set(key, { gain, source });
  }

  private sine(frequency: number, at: number, length: number, level: number, destination: AudioNode, end = frequency) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(frequency, at);
    o.frequency.exponentialRampToValueAtTime(end, at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.6, length * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g);
    g.connect(destination);
    g.connect(this.reverb);
    o.start(at);
    o.stop(at + length + 0.05);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  private noiseHit(at: number, length: number, type: BiquadFilterType, frequency: number, level: number, destination: AudioNode) {
    const c = this.ctx, source = c.createBufferSource(), filter = c.createBiquadFilter(), g = c.createGain();
    source.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, level), at + Math.min(0.05, length * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter);
    filter.connect(g);
    g.connect(destination);
    source.start(at, this.random());
    source.stop(at + length + 0.05);
    source.onended = () => { source.disconnect(); filter.disconnect(); g.disconnect(); };
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }
}
