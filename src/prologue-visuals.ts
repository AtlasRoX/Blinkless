// The prologue's picture: layers behind and in front of the cards that give the
// telling depth and a feeling for each moment. Dust drifts in three depths, a
// television dies into static, moonlight cuts through a bedroom window, the
// edges of the frame beat red with the heart, and the whole room shifts from the
// warm of a remembered evening to a cold, then a bloodied dark. Pure decoration:
// nothing here touches the story's timing, the angel, or the game's rules.

/** The colour of the room: a candlelit memory, cold glass, dread, then blood. */
export type PrologueTone = 'warm' | 'cold' | 'dread' | 'blood';
/** A one-card effect laid over the picture. */
export type PrologueFx = 'static' | 'moon';

export type PrologueLook = {
  tone?: PrologueTone;
  /** Omitted or null clears the effect. */
  fx?: PrologueFx | null;
  /** Heartbeats per minute for the red edge pulse; 0 stops it. */
  heart?: number;
};

type Mote = { x: number; y: number; z: number; drift: number; phase: number };

const MOTE_COUNT = 90;
const MOTE_COLOURS: Record<PrologueTone, string> = {
  warm: '232,197,138',
  cold: '168,190,205',
  dread: '150,160,150',
  blood: '205,70,56',
};
const STATIC_W = 320;
const STATIC_H = 240;

export class PrologueVisuals {
  private readonly layers: HTMLElement[] = [];
  private readonly dust = document.createElement('canvas');
  private readonly noise = document.createElement('canvas');
  private readonly crt = document.createElement('div');
  private staticAt = 0;
  private readonly moon = document.createElement('div');
  private readonly pulse = document.createElement('div');
  private readonly tone = document.createElement('div');
  private readonly grain = document.createElement('div');
  private readonly voiceLine = document.createElement('div');
  private voiceLevel: (() => number) | null = null;
  private voice = 0;
  private readonly motes: Mote[] = [];
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private frame = 0;
  private last = 0;
  private colour = MOTE_COLOURS.warm;
  private staticOn = false;
  private noiseImage: ImageData | null = null;
  private seed = 20070;

  constructor(private readonly root: HTMLElement) {
    this.tone.className = 'prologue-tone';
    this.dust.className = 'prologue-dust';
    this.noise.className = 'prologue-static';
    this.crt.className = 'prologue-crt';
    this.noise.width = STATIC_W;
    this.noise.height = STATIC_H;
    this.moon.className = 'prologue-moon';
    this.pulse.className = 'prologue-pulse';
    this.grain.className = 'prologue-grain';
    this.voiceLine.className = 'prologue-voice';
    for (const layer of [this.tone, this.dust, this.noise, this.crt, this.moon, this.pulse, this.grain, this.voiceLine]) {
      layer.setAttribute('aria-hidden', 'true');
      this.layers.push(layer);
    }
    for (let i = 0; i < MOTE_COUNT; i++) this.motes.push({ x: this.random(), y: this.random(), z: 0.15 + this.random() * 0.85, drift: 0.4 + this.random(), phase: this.random() * 6.28 });
  }

  /** Deterministic scatter: the same dust every telling, and no Math.random in a render loop. */
  private random(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  start(): void {
    const angel = this.root.querySelector('.prologue-angel');
    const shade = this.root.querySelector('.prologue-shade');
    if (!angel || !shade) return;
    // Tone sits behind the angel, dust between angel and shade, the rest in front of the shade.
    this.root.prepend(this.tone);
    angel.after(this.dust);
    shade.after(this.noise, this.crt, this.moon, this.pulse, this.grain, this.voiceLine);
    this.set({ tone: 'warm', fx: null, heart: 0 });
    this.resize();
    window.addEventListener('resize', this.resize);
    this.last = performance.now();
    if (this.reduceMotion) this.draw(0);
    else this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    for (const layer of this.layers) layer.remove();
    delete this.root.dataset.tone;
    delete this.root.dataset.fx;
    this.root.style.removeProperty('--bpm');
    this.root.style.removeProperty('--voice');
  }

  set(look: PrologueLook): void {
    if (look.tone) {
      this.root.dataset.tone = look.tone;
      this.colour = MOTE_COLOURS[look.tone];
    }
    if (look.fx !== undefined) {
      if (look.fx) this.root.dataset.fx = look.fx;
      else delete this.root.dataset.fx;
      this.staticOn = look.fx === 'static';
    }
    if (look.heart !== undefined) {
      this.root.style.setProperty('--bpm', String(look.heart));
      this.root.classList.toggle('beating', look.heart > 0);
    }
  }

  /** The voice-over's loudness, read every frame: the room breathes with it. */
  listen(level: () => number): void {
    this.voiceLevel = level;
  }

  private readonly resize = (): void => {
    this.dust.width = Math.max(320, Math.floor(window.innerWidth * 0.75));
    this.dust.height = Math.max(180, Math.floor(window.innerHeight * 0.75));
  };

  private readonly tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.draw(dt);
    const target = this.voiceLevel?.() ?? 0;
    // Quick to rise, slower to fall: a held breath, not a flicker.
    this.voice += (target - this.voice) * Math.min(1, dt * (target > this.voice ? 18 : 6));
    this.root.style.setProperty('--voice', this.voice.toFixed(3));
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(dt: number): void {
    const ctx = this.dust.getContext('2d');
    if (!ctx) return;
    const { width, height } = this.dust;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    const t = performance.now() / 1000;
    for (const m of this.motes) {
      // Near motes (large z) cross the frame faster and brighter: depth by parallax.
      m.y -= dt * 0.012 * m.drift * (0.4 + m.z);
      m.x += dt * 0.004 * Math.sin(t * 0.4 + m.phase) * m.z;
      if (m.y < -0.02) { m.y = 1.02; m.x = this.random(); }
      if (m.x < -0.02) m.x = 1.02;
      else if (m.x > 1.02) m.x = -0.02;
      const twinkle = 0.65 + 0.35 * Math.sin(t * (0.8 + m.drift) + m.phase);
      // Fine grains, not bokeh: the nearest are still soft, but small enough to sit in the picture.
      const radius = (0.35 + m.z * 1.15) * (width / 1920 + 0.4);
      const alpha = (0.08 + m.z * 0.3) * twinkle;
      const x = m.x * width;
      const y = m.y * height;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3);
      glow.addColorStop(0, `rgba(${this.colour},${alpha})`);
      glow.addColorStop(1, `rgba(${this.colour},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (this.staticOn) this.drawStatic();
  }

  /** A dying television: fine grey snow, a rolling bright band, torn lines, and a man who surfaces in it and is lost again. */
  private drawStatic(): void {
    const now = performance.now();
    // Television runs at its own slow frame rate.
    if (now - this.staticAt < 42) return;
    this.staticAt = now;
    const ctx = this.noise.getContext('2d');
    if (!ctx) return;
    this.noiseImage ??= ctx.createImageData(STATIC_W, STATIC_H);
    const data = this.noiseImage.data;
    const band = Math.floor(((now / 11) % (STATIC_H * 1.7)) - STATIC_H * 0.35);
    for (let y = 0; y < STATIC_H; y++) {
      const lift = Math.max(0, 1 - Math.abs(y - band) / 22) * 80;
      for (let x = 0; x < STATIC_W; x++) {
        const v = 20 + this.random() * 150 + lift + (y % 2 === 0 ? 0 : -14);
        const i = (y * STATIC_W + x) * 4;
        data[i] = v * 0.92;
        data[i + 1] = v * 0.98;
        data[i + 2] = v * 1.08;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(this.noiseImage, 0, 0);

    // The man on the television: a head and shoulders that come out of the snow and sink back.
    const cycle = (now / 1000) % 7;
    const rise = Math.min(1, Math.max(0, (cycle - 1.2) / 1.3)) * Math.min(1, Math.max(0, (5.6 - cycle) / 1.2));
    if (rise > 0.02) {
      const w = STATIC_W;
      const h = STATIC_H;
      const flick = 0.8 + this.random() * 0.2;
      ctx.save();
      ctx.filter = 'blur(2.5px)';
      ctx.fillStyle = `rgba(6,8,12,${(0.93 * rise * flick).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.37, w * 0.092, h * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.2, h);
      ctx.bezierCurveTo(w * 0.22, h * 0.7, w * 0.36, h * 0.6, w * 0.5, h * 0.58);
      ctx.bezierCurveTo(w * 0.64, h * 0.6, w * 0.78, h * 0.7, w * 0.8, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Torn lines: a few bands shift sideways, harder while the picture is trying to hold.
    const tears = 2 + Math.floor(this.random() * 3);
    for (let n = 0; n < tears; n++) {
      const y = Math.floor(this.random() * STATIC_H);
      const bh = 2 + Math.floor(this.random() * 8);
      const dx = Math.round((this.random() - 0.5) * (14 + rise * 22));
      ctx.drawImage(this.noise, 0, y, STATIC_W, bh, dx, y, STATIC_W, bh);
    }
  }
}
