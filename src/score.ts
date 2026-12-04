/**
 * The score and the story's sound effects, synthesized live with Web Audio.
 *
 * Every music cue first looks for a recorded file in /assets (for example a
 * piece made with a music generator, saved as `music-compline.mp3`). If it
 * exists, the recording plays; otherwise the synthesized version does. The
 * game sounds complete either way.
 *
 * Cues:
 *   compline  the chapel singing to itself: organ pedal, a distant choir and
 *             a slow chant line, heard as if through stone (loops)
 *   tenebrae  the candles dying: a rising cluster ending in one low impact
 *   dark      total darkness: a breathing sub drone and far-off organ notes
 *   reveal    the cold moment you see a statue has changed
 *   matins    after the power returns: a cold, anxious bed under the ticking clock
 * Effects: gate slam, thunder, wind gust, lamp guttering, paper, the power
 * coming back, the electric clock (start, tick, chime) and the oil tin.
 * Chapter IV: the Strepitus, the windlass, the lamp catching, and `light`, the
 * warm swell as the candles return.
 */

import { decode } from './recordings';
import { VoiceOver } from './voiceover';

export type ScoreBus = {
  ctx: AudioContext;
  master: GainNode;
  reverb: ConvolverNode;
  noise: AudioBuffer;
  ambience: GainNode;
  /** Positional routing shared with the rest of the soundscape. */
  route(gain: GainNode, x?: number, z?: number, y?: number): () => void;
};

export const AUDIO_FILES = ['music-compline', 'music-tenebrae', 'music-dark', 'music-reveal', 'music-matins', 'music-light', 'music-vigil', 'music-lauds', 'fx-gate-slam', 'fx-thunder-near', 'fx-lamp-gutter', 'fx-power-on', 'fx-clock-start', 'fx-clock-tick', 'fx-clock-chime', 'fx-oil-pickup', 'fx-phonograph-start', 'fx-page-turn', 'fx-keys', 'fx-strepitus', 'fx-windlass', 'fx-lamp-light', 'fx-dawn-birds', 'fx-pen', 'vo-ashcombe-1', 'vo-ashcombe-2', 'fx-passing-bell', 'fx-crypt', 'fx-crowd'] as const;
type AudioName = (typeof AUDIO_FILES)[number];
/** The looping beds that each have a recording, by the recording's name. */
const BED_OF: Partial<Record<AudioName, 'compline' | 'dark' | 'matins' | 'vigil'>> = { 'music-compline': 'compline', 'music-dark': 'dark', 'music-matins': 'matins', 'music-vigil': 'vigil' };
/** Where the reversed Tenebrae recording reaches its peak, in seconds. */
const TENEBRAE_PEAK = 6.62;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
type Vowel = 'ah' | 'oo' | 'oh';
const FORMANTS: Record<Vowel, [number, number, number]> = { ah: [730, 1090, 2440], oo: [300, 870, 2240], oh: [570, 840, 2410] };

// D Phrygian: the chapel's mode. Chords are voiced for a small choir over a
// constant D pedal; the chant is an original plainsong-like line.
const CHORDS = [
  [57, 62, 65], // D minor
  [58, 63, 67], // E flat
  [57, 62, 65],
  [58, 62, 65], // B flat over D
  [55, 62, 67], // G minor over D
  [58, 63, 67],
  [57, 60, 65], // F over D, unresolved
  [57, 62, 65],
];
const CHANT: [number, number][][] = [
  [[62, 1.3], [65, 1.0], [63, 1.5], [62, 2.6]],
  [[65, 0.9], [67, 0.9], [69, 1.7], [67, 0.8], [65, 0.8], [63, 1.1], [62, 2.6]],
  [[69, 1.0], [70, 1.3], [69, 0.8], [67, 0.8], [65, 1.3], [67, 1.0], [69, 2.6]],
  [[62, 1.0], [63, 0.9], [62, 0.8], [60, 1.1], [62, 3.2]],
];

export class Score {
  private files = new Map<AudioName, AudioBuffer>();
  private music: GainNode;
  private wall: BiquadFilterNode;
  private send: GainNode;
  private nodes = new Set<AudioScheduledSourceNode>();
  private beds = new Map<string, { gain: GainNode; stop(): void; synth: boolean }>();
  /** The source behind each recorded cue's gain, so a loop can be stopped. */
  private sourceOf = new WeakMap<GainNode, AudioBufferSourceNode>();
  private crank: { gain: GainNode; stop(): void } | null = null;
  private chord = 0;
  private nextChord = 0;
  private phrase = 0;
  private nextPhrase = 0;
  private nextOrgan = 0;
  private organWave: PeriodicWave;
  /** The reading voice for the note, the Book and the letters. */
  readonly voice: VoiceOver;
  private rng = (() => { let s = 1889; return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; })();

  constructor(private bus: ScoreBus) {
    const c = bus.ctx;
    this.music = c.createGain();
    this.music.gain.value = 0.9;
    this.wall = c.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = 2400;
    this.send = c.createGain();
    this.send.gain.value = 0.55;
    this.music.connect(this.wall);
    this.wall.connect(bus.master);
    this.wall.connect(this.send);
    this.send.connect(bus.reverb);
    this.voice = new VoiceOver(c, bus.master, this.music);
    // Organ pipe: strong fundamental, soft octave and twelfth, a breath of the fourth harmonic.
    this.organWave = c.createPeriodicWave(new Float32Array([0, 1, 0.42, 0.24, 0.1, 0.05]), new Float32Array(6));
    void this.load();
  }

  private async load() {
    await Promise.all(AUDIO_FILES.map(async (name) => {
      // No recording: the synthesized cue plays instead.
      const buffer = await decode(this.bus.ctx, name);
      if (!buffer) return;
      let peak = 0;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) for (const v of buffer.getChannelData(ch)) peak = Math.max(peak, Math.abs(v));
      const gain = 0.85 / Math.max(0.001, peak);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) { const d = buffer.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= gain; }
      this.files.set(name, buffer);
      this.upgrade(name);
    }));
  }

  /**
   * A bed asked for before its recording had decoded (Compline starts on the very
   * click that creates the audio context) began synthesized; switch it to the recording.
   */
  private upgrade(name: AudioName) {
    const key = BED_OF[name];
    if (!key || !this.beds.get(key)?.synth) return;
    this[key](false);
    this[key](true);
  }

  private get t() { return this.bus.ctx.currentTime; }

  private track<T extends AudioScheduledSourceNode>(node: T, ...extra: AudioNode[]): T {
    this.nodes.add(node);
    node.onended = () => { this.nodes.delete(node); node.disconnect(); extra.forEach((n) => n.disconnect()); };
    return node;
  }

  /**
   * Play a recorded cue if one was supplied. Returns its gain, or null.
   * Music goes to the music bus; pass a position for a spatial effect.
   */
  private file(name: AudioName, level: number, loop: boolean, opts: { delay?: number; rate?: number; at?: [number, number, number]; lowpass?: number; fadeIn?: number; dry?: boolean } = {}): GainNode | null {
    const buffer = this.files.get(name);
    if (!buffer) return null;
    const c = this.bus.ctx, source = c.createBufferSource(), gain = c.createGain(), start = this.t + (opts.delay ?? 0);
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = opts.rate ?? 1;
    this.sourceOf.set(gain, source);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + (opts.fadeIn ?? (loop ? 2.5 : 0.015)));
    let head: AudioNode = gain;
    const extra: AudioNode[] = [gain];
    if (opts.lowpass) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = opts.lowpass; source.connect(lp); lp.connect(gain); extra.push(lp); head = lp; } else source.connect(gain);
    void head;
    let cleanup: (() => void) | null = null;
    if (opts.at) cleanup = this.bus.route(gain, opts.at[0], opts.at[2], opts.at[1]);
    else if (name.startsWith('fx-')) { gain.connect(this.bus.master); if (!opts.dry) gain.connect(this.bus.reverb); }
    else gain.connect(this.music);
    this.track(source, ...extra).start(start);
    if (cleanup) { const done = cleanup; source.addEventListener('ended', () => done()); }
    return gain;
  }

  // ---- instruments ---------------------------------------------------------------

  /** One choir voice: detuned saws through three vowel formants, with late vibrato and breath. */
  private choirVoice(midi: number, start: number, length: number, level: number, vowel: Vowel, glideFrom?: number) {
    const c = this.bus.ctx, f = mtof(midi), out = c.createGain();
    const [f1, f2, f3] = FORMANTS[vowel].map((v) => v * (midi > 60 ? 1.12 : 1));
    const filters = [[f1, 7, 1], [f2, 9, 0.45], [f3, 12, 0.22]].map(([freq, q, g]) => {
      const bp = c.createBiquadFilter(), fg = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q; fg.gain.value = g;
      bp.connect(fg); fg.connect(out);
      return bp;
    });
    const vib = c.createOscillator(), vibDepth = c.createGain();
    vib.frequency.value = 4.6 + this.rng() * 0.8;
    vibDepth.gain.setValueAtTime(0, start);
    vibDepth.gain.linearRampToValueAtTime(f * 0.0045, start + Math.min(1.4, length * 0.6));
    vib.connect(vibDepth);
    for (const detune of [-7, 6]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = detune + (this.rng() - 0.5) * 4;
      if (glideFrom) { o.frequency.setValueAtTime(mtof(glideFrom), start); o.frequency.setTargetAtTime(f, start, 0.07); }
      else o.frequency.setValueAtTime(f, start);
      vibDepth.connect(o.frequency);
      filters.forEach((bp) => o.connect(bp));
      this.track(o).start(start);
      o.stop(start + length + 0.1);
    }
    const breath = c.createBufferSource(), breathFilter = c.createBiquadFilter(), breathGain = c.createGain();
    breath.buffer = this.bus.noise;
    breathFilter.type = 'bandpass'; breathFilter.frequency.value = 2600; breathFilter.Q.value = 1.2;
    breathGain.gain.value = 0.07;
    breath.connect(breathFilter); breathFilter.connect(breathGain); breathGain.connect(out);
    this.track(breath, breathFilter, breathGain).start(start, this.rng() * 3);
    breath.stop(start + length + 0.1);
    const attack = Math.min(0.9, length * 0.35);
    out.gain.setValueAtTime(0.0001, start);
    out.gain.exponentialRampToValueAtTime(level, start + attack);
    out.gain.setValueAtTime(level, start + length - Math.min(0.9, length * 0.35));
    out.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.05);
    out.connect(this.music);
    this.track(vib, vibDepth).start(start);
    vib.stop(start + length + 0.1);
    return out;
  }

  private organ(midi: number, start: number, length: number, level: number, destination: AudioNode = this.music) {
    const c = this.bus.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.setPeriodicWave(this.organWave);
    o.frequency.value = mtof(midi);
    o.detune.value = (this.rng() - 0.5) * 8;
    lp.type = 'lowpass'; lp.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(level, start + 1.8);
    g.gain.setValueAtTime(level, start + length - 2);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    o.connect(lp); lp.connect(g); g.connect(destination);
    this.track(o, lp, g).start(start);
    o.stop(start + length + 0.05);
  }

  private noiseBurst(start: number, length: number, type: BiquadFilterType, freq: number, q: number, level: number, destination: AudioNode, sweepTo?: number) {
    const c = this.bus.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bus.noise;
    f.type = type; f.frequency.setValueAtTime(freq, start); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, start + length);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(level, start + Math.min(0.012, length * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    s.connect(f); f.connect(g); g.connect(destination);
    this.track(s, f, g).start(start, this.rng() * 3);
    s.stop(start + length + 0.05);
    return g;
  }

  private sine(freq: number, start: number, length: number, level: number, destination: AudioNode, end?: number) {
    const c = this.bus.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(freq, start);
    if (end) o.frequency.exponentialRampToValueAtTime(end, start + length);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(level, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    o.connect(g); g.connect(destination);
    this.track(o, g).start(start);
    o.stop(start + length + 0.05);
  }

  // ---- music cues ----------------------------------------------------------------------

  /** The chapel singing to itself, through the stone. */
  compline(on: boolean, cut = false) {
    const t = this.t, bed = this.beds.get('compline');
    if (!on) {
      if (!bed) return;
      bed.gain.gain.cancelScheduledValues(t);
      bed.gain.gain.setTargetAtTime(0, t, cut ? 0.012 : 1.2);
      bed.stop();
      this.beds.delete('compline');
      return;
    }
    if (bed) return;
    const recorded = this.file('music-compline', 0.42, true);
    this.wall.frequency.setTargetAtTime(recorded ? 4200 : 1500, t, 0.5);
    const gain = recorded ?? this.bus.ctx.createGain();
    if (!recorded) { gain.gain.value = 1; gain.connect(this.music); }
    // Synthesized bed: drive the scheduler from update().
    this.chord = 0; this.phrase = 0; this.nextChord = t + 0.2; this.nextPhrase = t + 6;
    const synth = !recorded;
    const pedal = synth ? this.pedal(gain) : null;
    this.beds.set('compline', {
      gain,
      synth,
      stop: () => {
        // A recorded loop must really end, or it keeps playing silently under everything after it.
        if (recorded) { try { this.sourceOf.get(recorded)?.stop(this.t + (cut ? 0.05 : 3)); } catch { /* ended */ } }
        if (pedal) pedal.forEach((o) => { try { o.stop(this.t + (cut ? 0.05 : 3)); } catch { /* ended */ } });
        // Cut every scheduled voice too, so the silence after the lamp is total.
        if (cut) for (const node of this.nodes) { try { node.stop(this.t + 0.03); } catch { /* ended */ } }
      },
    });
  }

  private pedal(destination: GainNode) {
    const c = this.bus.ctx, oscs: OscillatorNode[] = [];
    for (const [midi, level] of [[38, 0.05], [45, 0.022], [50, 0.012]] as const) {
      const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      o.setPeriodicWave(this.organWave); o.frequency.value = mtof(midi);
      lp.type = 'lowpass'; lp.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, this.t); g.gain.exponentialRampToValueAtTime(level, this.t + 4);
      o.connect(lp); lp.connect(g); g.connect(destination);
      this.track(o, lp, g).start();
      oscs.push(o);
    }
    return oscs;
  }

  /** The candles dying: a rising cluster that ends in one low impact at `darkAt` seconds. */
  tenebrae(darkAt: number) {
    const t = this.t, c = this.bus.ctx;
    this.wall.frequency.setTargetAtTime(5200, t, 0.3);
    if (this.file('music-tenebrae', 0.9, false, { delay: Math.max(0, darkAt - TENEBRAE_PEAK) })) {
      this.sine(52, t + darkAt, 1.9, 0.42, this.music, 26);
      this.noiseBurst(t + darkAt, 0.9, 'lowpass', 420, 0.7, 0.26, this.music, 60);
      return;
    }
    const cluster = c.createGain(), lp = c.createBiquadFilter(), trem = c.createOscillator(), tremDepth = c.createGain();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(180, t); lp.frequency.exponentialRampToValueAtTime(2400, t + darkAt);
    cluster.gain.setValueAtTime(0.0001, t); cluster.gain.exponentialRampToValueAtTime(0.11, t + darkAt - 0.15);
    cluster.gain.setValueAtTime(0.11, t + darkAt - 0.05); cluster.gain.linearRampToValueAtTime(0, t + darkAt);
    trem.frequency.setValueAtTime(2.5, t); trem.frequency.linearRampToValueAtTime(9, t + darkAt);
    tremDepth.gain.value = 0.035;
    trem.connect(tremDepth); tremDepth.connect(cluster.gain);
    lp.connect(cluster); cluster.connect(this.music);
    this.track(trem, tremDepth, lp, cluster).start(t);
    trem.stop(t + darkAt + 0.1);
    for (const midi of [38, 39, 45, 46, 50.5]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(mtof(midi), t);
      o.frequency.exponentialRampToValueAtTime(mtof(midi + 0.7), t + darkAt);
      o.connect(lp);
      this.track(o).start(t);
      o.stop(t + darkAt + 0.05);
    }
    // High choir enters halfway, a minor second apart.
    for (const midi of [74, 75]) this.choirVoice(midi, t + darkAt * 0.45, darkAt * 0.55, 0.018, 'ah');
    // Pizzicato ticks: a heart slowing, then racing.
    let at = 0.35;
    while (at < darkAt - 0.3) {
      this.sine(98, t + at, 0.22, 0.05, this.music, 70);
      at += 0.62 - (at / darkAt) * 0.42;
    }
    // The impact: the last light goes and something enormous settles.
    this.sine(52, t + darkAt, 1.9, 0.5, this.music, 26);
    this.noiseBurst(t + darkAt, 0.9, 'lowpass', 420, 0.7, 0.32, this.music, 60);
  }

  /** Total darkness: a breathing sub drone, far organ notes, a glass tone. */
  dark(on: boolean) {
    const t = this.t, bed = this.beds.get('dark');
    if (!on) { if (bed) { bed.gain.gain.setTargetAtTime(0, t, 1.5); bed.stop(); this.beds.delete('dark'); } return; }
    if (bed) return;
    this.wall.frequency.setTargetAtTime(900, t, 2);
    if (this.loopBed('dark', 'music-dark', 0.45)) return;
    const c = this.bus.ctx, gain = c.createGain(), o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain();
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.09, t + 5);
    o.frequency.value = 36.7;
    lfo.frequency.value = 0.075; depth.gain.value = 0.05;
    lfo.connect(depth); depth.connect(gain.gain);
    o.connect(gain); gain.connect(this.music);
    this.track(o).start(t); this.track(lfo, depth).start(t);
    this.nextOrgan = t + 7;
    this.beds.set('dark', { gain, synth: true, stop: () => { try { o.stop(this.t + 4); lfo.stop(this.t + 4); } catch { /* ended */ } } });
  }

  /** After the power returns: a cold bed under the clock. Replaces the dark bed. */
  matins(on: boolean) {
    const t = this.t, bed = this.beds.get('matins');
    if (!on) { if (bed) { bed.gain.gain.setTargetAtTime(0, t, 1.5); bed.stop(); this.beds.delete('matins'); } return; }
    if (bed) return;
    this.dark(false);
    this.wall.frequency.setTargetAtTime(3600, t, 2);
    if (this.loopBed('matins', 'music-matins', 0.3)) return;
    const c = this.bus.ctx, gain = c.createGain(), o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain();
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.06, t + 4);
    o.type = 'sawtooth'; o.frequency.value = 73.4;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    lfo.frequency.value = 0.11; depth.gain.value = 0.03;
    lfo.connect(depth); depth.connect(gain.gain);
    o.connect(lp); lp.connect(gain); gain.connect(this.music);
    this.track(o, lp).start(t); this.track(lfo, depth).start(t);
    this.beds.set('matins', { gain, synth: true, stop: () => { try { o.stop(this.t + 3); lfo.stop(this.t + 3); } catch { /* ended */ } } });
  }

  /** The cold realization that a statue has changed. */
  reveal() {
    const t = this.t, c = this.bus.ctx;
    if (this.file('music-reveal', 0.8, false)) return;
    const g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(1300, t + 1.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 1.9); g.gain.setValueAtTime(0.16, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 2.3);
    lp.connect(g); g.connect(this.music);
    for (const midi of [36, 37, 48, 49]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi); o.detune.value = (this.rng() - 0.5) * 10;
      o.connect(lp); this.track(o).start(t); o.stop(t + 2.35);
    }
    const glass = c.createOscillator(), gg = c.createGain(), vib = c.createOscillator(), vd = c.createGain();
    glass.frequency.value = mtof(98);
    vib.frequency.value = 6.8; vd.gain.value = 9; vib.connect(vd); vd.connect(glass.frequency);
    gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(0.014, t + 1.6); gg.gain.linearRampToValueAtTime(0, t + 2.3);
    glass.connect(gg); gg.connect(this.music);
    this.track(glass, gg).start(t); this.track(vib, vd).start(t);
    glass.stop(t + 2.35); vib.stop(t + 2.35);
    window.setTimeout(() => { lp.disconnect(); g.disconnect(); }, 2600);
  }

  /** Schedules the synthesized beds a little ahead of the clock. */
  update() {
    const t = this.t, compline = this.beds.get('compline');
    if (compline?.synth) {
      if (t >= this.nextChord - 0.1) {
        const notes = CHORDS[this.chord++ % CHORDS.length], start = Math.max(t, this.nextChord), length = 11;
        notes.forEach((midi, i) => this.choirVoice(midi, start + i * 0.18, length, 0.012, i === 1 ? 'oh' : 'oo'));
        this.nextChord = start + 9;
      }
      if (t >= this.nextPhrase - 0.1) {
        const line = CHANT[this.phrase++ % CHANT.length];
        let at = Math.max(t, this.nextPhrase), previous: number | undefined;
        for (const [midi, length] of line) { this.choirVoice(midi, at, length + 0.25, 0.02, 'ah', previous); previous = midi; at += length; }
        this.nextPhrase = at + 7 + this.rng() * 5;
      }
    }
    if ((this.beds.has('dark') && !this.files.has('music-dark') || this.beds.get('matins')?.synth) && t >= this.nextOrgan) {
      this.organ([50, 45, 51, 48][Math.floor(this.rng() * 4)], t, 7, 0.018);
      if (this.rng() < 0.5) this.sine(mtof(93), t + 2, 5, 0.006, this.music);
      this.nextOrgan = t + 13 + this.rng() * 10;
    }
  }

  // ---- Chapter IV ------------------------------------------------------------------------

  /** The Strepitus: one enormous impact, then ringing silence. Nothing else in the game is this loud. */
  strepitus() {
    const t = this.t;
    // Every bed stops dead: the silence after is part of the sound.
    for (const [, bed] of this.beds) { bed.gain.gain.cancelScheduledValues(t); bed.gain.gain.setTargetAtTime(0, t, 0.03); bed.stop(); }
    this.beds.clear();
    this.wall.frequency.setTargetAtTime(2400, t, 0.1);
    if (this.file('fx-strepitus', 1.25, false)) { this.sine(31, t, 3.2, 0.45, this.bus.master, 22); return; }
    this.sine(46, t, 3.8, 0.9, this.bus.master, 24);
    this.noiseBurst(t, 1.6, 'lowpass', 900, 0.6, 0.9, this.bus.master, 70);
    this.noiseBurst(t, 5.5, 'bandpass', 1900, 2.5, 0.1, this.bus.reverb, 600);
  }

  /** The windlass ratchet and chain, looping while the crank turns. */
  windlass(on: boolean, x: number, y: number, z: number) {
    const t = this.t;
    if (!on) {
      if (!this.crank) return;
      this.crank.gain.gain.cancelScheduledValues(t); this.crank.gain.gain.setTargetAtTime(0, t, 0.04);
      this.crank.stop(); this.crank = null;
      return;
    }
    if (this.crank) return;
    const gain = this.file('fx-windlass', 0.85, true, { at: [x, y, z], fadeIn: 0.05 });
    if (gain) { const source = this.sourceOf.get(gain); this.crank = { gain, stop: () => { try { source?.stop(this.t + 0.2); } catch { /* ended */ } } }; return; }
    // Synthesized ratchet: a click every tooth while the crank turns.
    const out = this.bus.ctx.createGain(); out.gain.value = 1; out.connect(this.bus.master);
    const timer = window.setInterval(() => this.noiseBurst(this.t, 0.035, 'bandpass', 2400 + this.rng() * 600, 6, 0.09, out), 115);
    this.crank = { gain: out, stop: () => { window.clearInterval(timer); window.setTimeout(() => out.disconnect(), 400); } };
  }

  /** Oil into the lamp, then the flame from the lantern catching. */
  lampLight(x: number, y: number, z: number) {
    if (this.file('fx-lamp-light', 0.9, false, { at: [x, y, z] })) return;
    const t = this.t;
    this.noiseBurst(t, 0.9, 'bandpass', 520, 1.5, 0.1, this.bus.master);
    this.noiseBurst(t + 1.1, 0.55, 'lowpass', 900, 0.8, 0.28, this.bus.master, 200);
  }

  /** The light flowing back: a warm swell under the relighting candles. */
  light() {
    this.wall.frequency.setTargetAtTime(3200, this.t, 1.5);
    if (this.file('music-light', 0.75, false)) return;
    const t = this.t;
    [50, 57, 62, 66, 69].forEach((midi, i) => this.choirVoice(midi, t + i * 0.35, 9, 0.016, i % 2 ? 'oh' : 'ah'));
    this.organ(38, t, 10, 0.03);
  }

  // ---- Chapter V -------------------------------------------------------------------------

  /** A recorded loop as a bed that really stops (its source ends, not just its gain). */
  private loopBed(key: string, name: AudioName, level: number, opts: { dry?: boolean } = {}) {
    if (this.beds.has(key)) return true;
    const gain = this.file(name, level, true, opts);
    if (!gain) return false;
    const source = this.sourceOf.get(gain);
    this.beds.set(key, { gain, synth: false, stop: () => { try { source?.stop(this.t + 3); } catch { /* ended */ } } });
    return true;
  }

  private endBed(key: string, fade = 1.2) {
    const bed = this.beds.get(key);
    if (!bed) return;
    bed.gain.gain.cancelScheduledValues(this.t); bed.gain.gain.setTargetAtTime(0, this.t, fade / 3); bed.stop(); this.beds.delete(key);
  }

  /** The vigil: a held breath under the last minute and a quarter. */
  vigil(on: boolean) {
    if (!on) { this.endBed('vigil'); return; }
    this.endBed('dark'); this.endBed('matins');
    this.wall.frequency.setTargetAtTime(2600, this.t, 2);
    if (this.loopBed('vigil', 'music-vigil', 0.5)) return;
    const t = this.t, c = this.bus.ctx, gain = c.createGain(), o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain();
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.08, t + 4);
    o.frequency.value = 36.7; lfo.frequency.value = 0.9; depth.gain.value = 0.03;
    lfo.connect(depth); depth.connect(gain.gain); o.connect(gain); gain.connect(this.music);
    this.track(o).start(t); this.track(lfo, depth).start(t);
    this.beds.set('vigil', { gain, synth: true, stop: () => { try { o.stop(this.t + 3); lfo.stop(this.t + 3); } catch { /* ended */ } } });
  }

  /** First light: a choir blooming as the rose window fills. */
  lauds() {
    this.vigil(false);
    this.wall.frequency.setTargetAtTime(4200, this.t, 2);
    if (this.file('music-lauds', 0.8, false)) return;
    const t = this.t;
    [50, 57, 62, 66, 69, 74].forEach((midi, i) => this.choirVoice(midi, t + i * 0.4, 11, 0.016, i % 2 ? 'oh' : 'ah'));
    this.organ(38, t, 12, 0.03);
  }

  /** Morning outside the gate: birds and a cold wind, no church around them. */
  birds(on: boolean) {
    if (!on) { this.endBed('birds', 0.5); return; }
    this.loopBed('birds', 'fx-dawn-birds', 0.6, { dry: true });
  }

  /** A steel pen on old paper. */
  pen() {
    if (this.file('fx-pen', 0.7, false)) return;
    const t = this.t;
    for (let i = 0; i < 9; i++) this.noiseBurst(t + i * 0.16 + this.rng() * 0.05, 0.08, 'bandpass', 3800, 3, 0.05, this.bus.master);
  }

  stopAll() {
    this.windlass(false, 0, 0, 0);
    for (const [, bed] of this.beds) { bed.gain.gain.setTargetAtTime(0, this.t, 0.05); bed.stop(); }
    this.beds.clear();
    for (const node of this.nodes) { try { node.stop(); } catch { /* ended */ } }
    this.nodes.clear();
    this.wall.frequency.setTargetAtTime(2400, this.t, 0.1);
  }

  // ---- effects ---------------------------------------------------------------------------

  /** A rusted hinge, then the gate hitting its stop and the latch dropping. */
  gateSlam(x: number, z: number) {
    if (this.file('fx-gate-slam', 1, false, { at: [x, 1.4, z] })) return;
    const c = this.bus.ctx, t = this.t, out = c.createGain();
    out.gain.value = 1;
    const cleanup = this.bus.route(out, x, z, 1.4);
    const squeal = c.createOscillator(), fm = c.createOscillator(), fmDepth = c.createGain(), sg = c.createGain(), bp = c.createBiquadFilter();
    squeal.frequency.setValueAtTime(690, t); squeal.frequency.exponentialRampToValueAtTime(470, t + 0.5);
    fm.frequency.value = 41; fmDepth.gain.value = 70; fm.connect(fmDepth); fmDepth.connect(squeal.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
    sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.06, t + 0.12); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    squeal.connect(bp); bp.connect(sg); sg.connect(out);
    this.track(squeal, bp, sg).start(t); this.track(fm, fmDepth).start(t); squeal.stop(t + 0.55); fm.stop(t + 0.55);
    const hit = t + 0.5;
    const strike = this.noiseBurst(hit, 0.05, 'highpass', 400, 0.5, 0.9, out);
    void strike;
    [176, 281, 402, 587, 812, 1104, 1530].forEach((freq, i) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.bus.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 28;
      g.gain.setValueAtTime(0.0001, hit); g.gain.exponentialRampToValueAtTime(1.6 / (i + 1.5), hit + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, hit + 2.4 - i * 0.22);
      s.connect(f); f.connect(g); g.connect(out);
      this.track(s, f, g).start(hit, this.rng()); s.stop(hit + 2.5);
    });
    this.sine(70, hit, 0.4, 0.5, out, 33);
    for (const d of [0.09, 0.16]) this.noiseBurst(hit + d, 0.02, 'highpass', 3200, 0.7, 0.22, out);
    window.setTimeout(cleanup, 3500);
  }

  /** Thunder: a crack for near strikes, then a long rolling rumble. */
  thunder(power = 1) {
    if (this.file('fx-thunder-near', 0.35 + power * 0.65, false, { rate: 0.82 + power * 0.18, lowpass: 500 + power * power * 9000 })) return;
    const c = this.bus.ctx, t = this.t, out = c.createGain();
    out.gain.value = 0.55 + power * 0.45;
    out.connect(this.bus.master); out.connect(this.bus.reverb);
    if (power > 0.6) this.noiseBurst(t, 0.35, 'bandpass', 1400, 0.4, 0.35 * power, out, 300);
    const s = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), length = 5.5 + power * 2.5;
    s.buffer = this.bus.noise; s.loop = true;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, t); lp.frequency.exponentialRampToValueAtTime(90, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.35);
    let at = 0.35;
    while (at < length - 1) { const swell = 0.18 + this.rng() * 0.4; at += 0.5 + this.rng() * 1.2; g.gain.exponentialRampToValueAtTime(swell, t + at); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(lp); lp.connect(g); g.connect(out);
    this.track(s, lp, g, out).start(t, this.rng() * 3); s.stop(t + length + 0.1);
  }

  /** Cold air through broken leading. */
  windGust() {
    const c = this.bus.ctx, t = this.t, g = this.noiseBurst(t, 4.2, 'bandpass', 280, 3, 0.07, this.bus.ambience);
    void g;
    const whistle = c.createOscillator(), wg = c.createGain();
    whistle.frequency.setValueAtTime(1050, t); whistle.frequency.linearRampToValueAtTime(1240, t + 2); whistle.frequency.linearRampToValueAtTime(980, t + 4);
    wg.gain.setValueAtTime(0.0001, t); wg.gain.exponentialRampToValueAtTime(0.006, t + 1.6); wg.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    whistle.connect(wg); wg.connect(this.bus.ambience);
    this.track(whistle, wg).start(t); whistle.stop(t + 4.3);
  }

  /** An oil flame starving: crackles that thin out, then a soft last breath. */
  lampGutter(x: number, y: number, z: number, length: number) {
    if (this.file('fx-lamp-gutter', 1, false, { at: [x, y, z], rate: 3.2 / length })) return;
    const c = this.bus.ctx, t = this.t, out = c.createGain();
    out.gain.value = 1;
    const cleanup = this.bus.route(out, x, z, y);
    for (let i = 0; i < 30; i++) {
      const at = Math.pow(this.rng(), 0.7) * length;
      this.noiseBurst(t + at, 0.008 + this.rng() * 0.014, 'bandpass', 2000 + this.rng() * 4000, 1.5, 0.05 + this.rng() * 0.09, out);
    }
    this.noiseBurst(t + length, 0.32, 'lowpass', 900, 0.7, 0.12, out, 200);
    this.sine(3100, t + length + 0.05, 0.06, 0.012, out);
    window.setTimeout(cleanup, (length + 1.5) * 1000);
  }

  /** The knife switch, the relay, the dynamo winding up and the lamps buzzing on. */
  powerOn(x: number, z: number) {
    if (this.file('fx-power-on', 1, false, { at: [x, 1.4, z] })) return;
    const t = this.t;
    this.noiseBurst(t, 0.12, 'bandpass', 850, 1, 0.4, this.bus.master);
    this.sine(95, t, 0.6, 0.06, this.bus.master, 49);
    this.sine(60, t + 0.2, 3.5, 0.04, this.bus.master, 120);
  }

  /** The electric clock shuddering back into motion. */
  clockStart(x: number, y: number, z: number) {
    if (this.file('fx-clock-start', 1, false, { at: [x, y, z] })) return;
    const t = this.t;
    this.noiseBurst(t, 1.2, 'bandpass', 900, 3, 0.08, this.bus.master, 300);
    this.clockTick(x, y, z, 1.3);
  }

  /** One tick of the escapement; `delay` in seconds. */
  clockTick(x: number, y: number, z: number, delay = 0) {
    if (this.file('fx-clock-tick', 0.32, false, { at: [x, y, z], delay })) return;
    const c = this.bus.ctx, t = this.t + delay, out = c.createGain();
    out.gain.value = 1;
    const cleanup = this.bus.route(out, x, z, y);
    this.noiseBurst(t, 0.03, 'bandpass', 3800, 4, 0.08, out);
    this.sine(1900, t, 0.05, 0.02, out);
    window.setTimeout(cleanup, (delay + 0.5) * 1000);
  }

  /** One strike of the clock's bell. */
  clockChime(x: number, y: number, z: number) {
    if (this.file('fx-clock-chime', 0.7, false, { at: [x, y, z] })) return;
    const t = this.t;
    [[1, 0.09, 4.5], [2.76, 0.04, 2.6], [5.4, 0.02, 1.4], [8.93, 0.01, 0.8]].forEach(([ratio, level, length]) => this.sine(196 * ratio, t, length, level, this.bus.master));
  }

  /** Picking up the lamp-oil tin. */
  oilPickup() {
    if (this.file('fx-oil-pickup', 0.8, false)) return;
    const t = this.t;
    this.sine(2600, t, 0.12, 0.02, this.bus.master);
    this.noiseBurst(t + 0.1, 0.5, 'lowpass', 900, 0.8, 0.05, this.bus.master);
  }

  /**
   * Ashcombe's 1889 cylinder: the motor, the needle, then his voice from the horn.
   * Returns the seconds until his first word, or -1 when there is no recording.
   */
  phonograph(x: number, y: number, z: number): number {
    this.file('fx-phonograph-start', 0.6, false, { at: [x, y, z] });
    return this.file('vo-ashcombe-1', 1, false, { at: [x, y, z], delay: 1.6 }) ? 1.6 + 1.3 : -1;
  }

  /**
   * Ashcombe's last cylinder (the chamber): the machine runs, but the wax is too worn
   * to give back more than a voice under the hiss. Returns seconds until the words.
   */
  lastCylinder(x: number, y: number, z: number): number {
    this.file('fx-phonograph-start', 0.6, false, { at: [x, y, z] });
    this.file('fx-phonograph-start', 0.35, false, { at: [x, y, z], delay: 2.3, rate: .8, lowpass: 2400 });
    const t = this.t;
    for (let i = 0; i < 26; i++) this.noiseBurst(t + 2 + i * .8, .9, 'bandpass', 900 + this.rng() * 900, 1.2, .05, this.bus.master);
    // The worn voice itself, from the horn (scripts/wax-cylinder.mjs ages it).
    this.file('vo-ashcombe-2', 1, false, { at: [x, y, z], delay: 2.4 });
    return 2.4;
  }

  /** One toll of the passing bell, from the tower. */
  passingBell(x: number, y: number, z: number) {
    if (this.file('fx-passing-bell', 1, false, { at: [x, y, z] })) return;
    const t = this.t;
    [[1, 0.12, 6], [2.0, 0.05, 4], [2.76, 0.04, 3], [5.4, 0.02, 1.6]].forEach(([ratio, level, length]) => this.sine(110 * ratio, t, length, level, this.bus.master));
  }

  /** The crypt's own air: drips and the weight of the hill. */
  crypt(on: boolean) {
    if (!on) { this.endBed('crypt', 1.5); return; }
    this.loopBed('crypt', 'fx-crypt', 0.55, { dry: true });
  }

  /** Hollowcombe coming up the hill with its lanterns (ending D). */
  crowd(on: boolean) {
    if (!on) { this.endBed('crowd', 2); return; }
    this.loopBed('crowd', 'fx-crowd', 0.42, { dry: true });
  }

  /** A heavy vellum page turning. */
  pageTurn() {
    if (this.file('fx-page-turn', 0.55, false)) return;
    this.noiseBurst(this.t, 0.5, 'bandpass', 2400, 0.8, 0.06, this.bus.master);
  }

  /** Two iron keys lifted on their ring. */
  keys() {
    if (this.file('fx-keys', 0.8, false)) return;
    const t = this.t;
    [3100, 4200, 2700].forEach((f, i) => this.sine(f, t + i * 0.07, 0.25, 0.02, this.bus.master));
  }

  /** A folded note opening. */
  paper() {
    const t = this.t;
    for (let i = 0; i < 7; i++) this.noiseBurst(t + i * 0.08 + this.rng() * 0.05, 0.07 + this.rng() * 0.06, 'bandpass', 2600 + this.rng() * 1500, 0.9, 0.05 + this.rng() * 0.04, this.bus.master);
  }
}
