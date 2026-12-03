// The title screen's sound: the chapel's room tone, a low drone, the vigil clock
// ticking, and now and then stone shifting somewhere out of sight. Browsers allow
// sound only after a click or key, so it fades in on the first one on the title.
import { decode } from './recordings';

const LEVEL = 0.6;
const FADE_IN = 1.2;
const FADE_OUT = 0.25;
const TICK_MS = 1000;
const SHIFT_MIN_MS = 14_000;
const SHIFT_RANGE_MS = 22_000;

type Clip = 'chapel-ambience' | 'fx-clock-tick' | 'stone-shift-a' | 'stone-shift-b';
const CLIPS: readonly Clip[] = ['chapel-ambience', 'fx-clock-tick', 'stone-shift-a', 'stone-shift-b'];

export class MenuAmbience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private clips = new Map<Clip, AudioBuffer>();
  private active = false;
  private muted = false;
  private tickTimer = 0;
  private shiftTimer = 0;

  constructor() {
    const unlock = () => {
      if (!this.active) return;
      this.ensureContext();
      this.apply();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => this.apply());
  }

  /** True while the title is on screen and nothing else (the story) is speaking. */
  setActive(value: boolean): void {
    this.active = value;
    // After the story, the click that started it already lets sound play.
    if (value && navigator.userActivation?.hasBeenActive) this.ensureContext();
    this.apply();
  }

  mute(value: boolean): void {
    this.muted = value;
    this.apply();
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const c = (this.ctx = new AudioContext());
    const master = (this.master = c.createGain());
    master.gain.value = 0;
    master.connect(c.destination);
    // Room drone, felt more than heard.
    const drone = c.createGain();
    drone.gain.value = 0.012;
    drone.connect(master);
    for (const frequency of [35.7, 53.6, 71.65]) {
      const o = c.createOscillator();
      o.frequency.value = frequency;
      o.connect(drone);
      o.start();
    }
    void Promise.all(CLIPS.map(async (name) => {
      const buffer = await decode(c, name);
      if (!buffer) return;
      normalize(buffer);
      this.clips.set(name, buffer);
      if (name === 'chapel-ambience') this.loopAmbience(buffer);
    }));
  }

  private loopAmbience(buffer: AudioBuffer): void {
    if (!this.ctx || !this.master) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0.55;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  private apply(): void {
    const c = this.ctx;
    if (!c || !this.master) return;
    const audible = this.active && !this.muted && !document.hidden;
    const t = c.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(audible ? LEVEL : 0, t, audible ? FADE_IN : FADE_OUT);
    window.clearInterval(this.tickTimer);
    window.clearTimeout(this.shiftTimer);
    if (audible) {
      if (c.state === 'suspended') void c.resume();
      this.tickTimer = window.setInterval(() => this.play('fx-clock-tick', 0.07, 0.6), TICK_MS);
      this.scheduleShift();
    } else if (c.state === 'running') {
      // Suspend once the fade has finished, so the game's own soundscape has the device.
      const ctx = c;
      window.setTimeout(() => {
        if (!(this.active && !this.muted && !document.hidden) && ctx.state === 'running') void ctx.suspend();
      }, FADE_OUT * 5000);
    }
  }

  private scheduleShift(): void {
    this.shiftTimer = window.setTimeout(() => {
      this.play(Math.random() < 0.5 ? 'stone-shift-a' : 'stone-shift-b', 0.16, -0.7 + Math.random() * 1.4, 0.85 + Math.random() * 0.2);
      this.scheduleShift();
    }, SHIFT_MIN_MS + Math.random() * SHIFT_RANGE_MS);
  }

  /** A one-shot, panned and muffled as though it came from the far end of the nave. */
  private play(name: Clip, volume: number, pan: number, rate = 1): void {
    const buffer = this.clips.get(name);
    if (!this.ctx || !this.master || !buffer) return;
    const c = this.ctx;
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const panner = c.createStereoPanner();
    const gain = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    panner.pan.value = pan;
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.master);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      panner.disconnect();
      gain.disconnect();
    };
    source.start();
  }
}

/** Bring a recording to a common loudness, as the game's soundscape does. */
function normalize(buffer: AudioBuffer): void {
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    for (const v of buffer.getChannelData(ch)) {
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
      count++;
    }
  }
  const gain = Math.min(32, 0.14 / Math.max(0.001, Math.sqrt(sum / count)), 0.92 / Math.max(0.001, peak));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
}
