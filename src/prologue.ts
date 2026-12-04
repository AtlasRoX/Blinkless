// The opening: the story behind Blinkless, told between blinks. The stone angel
// behind the words comes closer only while the eyes are shut, never while it is
// watched, as in the game. Its sound is in src/prologue-score.ts.

import { PrologueScore,type PrologueMood } from './prologue-score';
import { PrologueVisuals,type PrologueFx,type PrologueTone } from './prologue-visuals';

type Beat = {
  /** Small capitals above the lines: a year, a time. */
  eyebrow?: string;
  /** Static, trusted markup (only <em>). */
  lines: string[];
  /** A team or designer mark above the lines. */
  logo?: { src: string; alt: string; width: number; height: number };
  /** A handwritten signature under the lines. */
  sign?: string;
  /** The designer's mark under the lines, instead of a handwritten signature. */
  signLogo?: { src: string; alt: string; width: number; height: number };
  /** The last card: carved letters, alone, after a breath of silence. */
  final?: boolean;
  /** Index into ANGEL_STAGES: how close the angel stands. */
  angel: number;
  /** What changes in the sound as this card opens. */
  mood?: PrologueMood;
  /** Seconds after the card opens for the cold sting of something gone. */
  reveal?: number;
  /** The colour of the room behind the card. */
  tone?: PrologueTone;
  /** An effect over the picture for this card only. */
  fx?: PrologueFx;
  /** How the eyes close before this card: a quick double blink, a heavy slow one, or a fearful flutter. */
  blink?: 'double' | 'slow' | 'flutter';
  /** A whispered voice-over in /assets (optional: the card plays without it). */
  voice?: string;
};

type Stage = { opacity: number; scale: number; x: number; y: number; blur: number };

const BEATS: Beat[] = [
  { logo: { src: '/assets/chronostrider-logo.webp', alt: 'Team ChronoStrider', width: 455, height: 144 }, lines: ['TEAM CHRONOSTRIDER PRESENTS'], angel: 0, mood: { box: 1 }, tone: 'warm' },
  { logo: { src: '/assets/ghostcache-logo.webp', alt: 'GhostCache_', width: 311, height: 132 }, lines: ['A STORY FROM ITS DESIGNER'], angel: 0, tone: 'warm' },
  { eyebrow: '2007', lines: ['I was four years old', 'the first time I saw them.'], angel: 0, voice: 'vo-prologue-1', tone: 'warm' },
  { lines: ['A stone angel, its face in its hands.', 'Every time she looked away,', 'it was closer.'], angel: 2, voice: 'vo-prologue-2', tone: 'cold', blink: 'slow' },
  // The music box stops dead on the warning.
  { lines: ['A man on a television warned her:', '“Don’t blink.”'], angel: 3, mood: { box: 0 }, voice: 'vo-prologue-3', tone: 'cold', fx: 'static', blink: 'double' },
  { lines: ['That night I didn’t sleep.', 'I kept my eyes on the dark corner of my room.'], angel: 4, mood: { tick: true, breath: true }, voice: 'vo-prologue-4', tone: 'dread', fx: 'moon', blink: 'flutter' },
  { eyebrow: 'YEARS LATER', lines: ['I saw one again. I told myself it was only stone.', 'I still didn’t look away.'], angel: 7, mood: { tick: false, breath: false, bed: 'vigil', heart: 60 }, reveal: 1.6, voice: 'vo-prologue-5', tone: 'dread', blink: 'slow' },
  { lines: ['So we built a chapel', 'and filled it with them.'], angel: 8, mood: { heart: 76 }, voice: 'vo-prologue-6', tone: 'blood' },
  // The lullaby comes back, winding down and out of tune.
  { lines: ['This is the fear that kept a four-year-old awake.', 'Now it is yours.'], signLogo: { src: '/assets/ghostcache-logo.webp', alt: 'GhostCache_', width: 311, height: 132 }, angel: 9, mood: { heart: 96, box: 2 }, voice: 'vo-prologue-7', tone: 'blood', blink: 'slow' },
  { lines: ['Don’t blink.'], final: true, angel: 10, voice: 'vo-prologue-8', tone: 'blood' },
];

/** Far and blurred at the edges of the dark, then nearer at every blink, then face to face. x is in vw, y in vh. */
const ANGEL_STAGES: Stage[] = [
  { opacity: 0, scale: 0.4, x: 0, y: 0, blur: 4 },
  { opacity: 0.2, scale: 0.34, x: -24, y: -3, blur: 3 },
  { opacity: 0.24, scale: 0.4, x: 20, y: -4, blur: 2.4 },
  { opacity: 0.28, scale: 0.48, x: -9, y: -3, blur: 2 },
  { opacity: 0.32, scale: 0.58, x: 26, y: -5, blur: 1.6 },
  { opacity: 0.34, scale: 0.66, x: -15, y: -3, blur: 1.2 },
  { opacity: 0.38, scale: 0.76, x: 7, y: -2, blur: 0.9 },
  { opacity: 0.44, scale: 0.88, x: -3, y: -1, blur: 0.5 },
  { opacity: 0.52, scale: 1.02, x: 0, y: 0, blur: 0.2 },
  { opacity: 0.62, scale: 1.22, x: 0, y: 2, blur: 0 },
  { opacity: 0.86, scale: 1.9, x: 0, y: 12, blur: 0 },
];

/** The carved eye (cut from assets/source/branding/eye.png): the opening screen's eye and the I of BLINK. Its lens ends at 77% of its height; the drip runs below. */
const EYE = '<img class="{0}" src="/assets/prologue-eye.webp" alt="" width="169" height="960" decoding="async"/>';

/** Also read by the inline script in index.html, so the title never flashes before the first telling. */
const SEEN_KEY = 'blinkless:prologue-seen';
/** Lid timing (matches style.css): the close is quick, the eyes stay shut a moment. */
const CLOSE_MS = 130;
const SHUT_MS = 170;
/** The silence before the last card. */
const HUSH_MS = 1150;
/** A heavy blink: the lids take their time, and the dark holds a moment longer. */
const HEAVY_SHUT_MS = 1050;
const ADVANCE_KEYS = ['Space', 'Enter', 'ArrowRight'];

let running: Promise<void> | null = null;

/** The whispered voice-over. Missing files or blocked playback simply mean a silent card. */
class Narrator {
  private clip: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private samples: Uint8Array | null = null;
  constructor(private readonly muted: boolean) {}
  private listen(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.55;
      this.analyser.connect(this.ctx.destination);
      this.samples = new Uint8Array(this.analyser.fftSize);
    } catch {
      this.ctx = null;
      this.analyser = null;
    }
  }
  /** Starts the clip; resolves with its length in seconds (0 when nothing plays). */
  async play(name: string): Promise<number> {
    this.stop();
    if (this.muted) return 0;
    this.listen();
    const clip = new Audio(`/assets/${name}.mp3`);
    clip.volume = 1;
    if (this.ctx && this.analyser) {
      void this.ctx.resume();
      this.ctx.createMediaElementSource(clip).connect(this.analyser);
    }
    this.clip = clip;
    try {
      await clip.play();
    } catch {
      if (this.clip === clip) this.clip = null;
      return 0;
    }
    return Number.isFinite(clip.duration) ? clip.duration : 0;
  }
  /** How loud the voice is right now, 0 to 1. Reads into one reused buffer: safe every frame. */
  level(): number {
    if (!this.clip || !this.analyser || !this.samples) return 0;
    this.analyser.getByteTimeDomainData(this.samples as Uint8Array<ArrayBuffer>);
    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const d = (this.samples[i] - 128) / 128;
      sum += d * d;
    }
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4.5);
  }
  stop(): void {
    this.clip?.pause();
    this.clip = null;
  }
  dispose(): void {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}

export function prologueSeen(): boolean {
  // Skip on reload (same browser session) but play again in a fresh tab.
  if (sessionStorage.getItem(SEEN_KEY) === '1') return true;
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Tell the story once; calling it again while it plays returns the same telling.
 * Called from a click (the title's THE STORY), it starts with sound at once;
 * otherwise it first asks for the click or key that browsers require before sound.
 */
export function playPrologue(options: { muted: boolean; fromGesture: boolean }): Promise<void> {
  running ??= tell(options).finally(() => {
    running = null;
  });
  return running;
}

async function tell({ muted, fromGesture }: { muted: boolean; fromGesture: boolean }): Promise<void> {
  const root = document.getElementById('prologue');
  const card = root?.querySelector<HTMLElement>('.prologue-card');
  const angel = root?.querySelector<HTMLElement>('.prologue-angel');
  const progress = root?.querySelector<HTMLElement>('.prologue-progress i');
  const skipButton = document.getElementById('prologue-skip');
  if (!root || !card || !angel || !progress || !skipButton) return;

  // Created inside a gesture, so the browser lets it play.
  const audio: { score: PrologueScore | null } = { score: null };
  const unlock = () => {
    audio.score ??= new PrologueScore(muted);
    audio.score.unlock();
  };
  if (fromGesture) unlock();

  const narrator = new Narrator(muted);
  let skipped = false;
  let gated = !fromGesture;
  let wake: (() => void) | null = null;
  // An interruptible wait: Space or a click ends it early, Escape ends the whole telling.
  const hold = (ms: number) =>
    new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        wake = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      wake = done;
    });
  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const skip = () => {
    skipped = true;
    wake?.();
  };
  const advance = () => {
    unlock();
    // On the opening screen any key or click opens the eyes; later, it turns the card.
    gated = false;
    wake?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') skip();
    else if (ADVANCE_KEYS.includes(e.code) || (gated && !e.ctrlKey && !e.metaKey && !e.altKey && e.code !== 'KeyV')) advance();
    else return;
    e.preventDefault();
  };
  const onClick = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('#prologue-skip')) return;
    advance();
  };
  skipButton.addEventListener('click', skip);
  window.addEventListener('keydown', onKey);
  root.addEventListener('click', onClick);
  // Nothing behind the story can take focus or a key: Space must never press ENTER THE CHAPEL.
  const menu = document.getElementById('menu');
  if (menu) menu.inert = true;
  (document.activeElement as HTMLElement | null)?.blur();

  // Eyes closed at the start: the first card is the first thing they open on.
  root.classList.remove('leaving');
  root.classList.add('playing', 'shut');
  setStage(angel, ANGEL_STAGES[0]);
  progress.style.width = '0';
  const visuals = new PrologueVisuals(root);
  visuals.start();
  visuals.listen(() => narrator.level());
  const ready = Promise.race([preload(), pause(1500)]);

  if (gated) {
    await pause(CLOSE_MS);
    renderGate(card);
    root.classList.add('gate');
    root.classList.remove('shut');
    // Wait for the click or key that lets sound play (or Escape).
    while (gated && !skipped) await hold(60_000);
    if (!skipped) {
      // The stone eye grinds open on the click, and holds you a moment before the first blink.
      root.classList.add('waking');
      await pause(160);
      audio.score?.blink({ pan: 0, near: 0.35, first: true });
      await pause(900);
    }
    root.classList.add('shut');
    await pause(CLOSE_MS + SHUT_MS);
    root.classList.remove('gate', 'waking');
  }
  await ready;

  let stage = 0;
  for (let i = 0; i < BEATS.length && !skipped; i++) {
    const beat = BEATS[i];
    if (beat.final) {
      // Everything stops. The lids close on nothing at all.
      audio.score?.silence();
      root.classList.add('shut');
      await pause(CLOSE_MS + HUSH_MS);
    } else {
      await preBlinks(root, beat.blink, () => audio.score?.blink(null));
      root.classList.toggle('heavy', beat.blink === 'slow');
      root.classList.add('shut');
      const next = ANGEL_STAGES[beat.angel];
      audio.score?.blink(beat.angel !== stage && next.opacity > 0 ? { pan: next.x / 30, near: beat.angel / (ANGEL_STAGES.length - 1), first: stage === 0 } : null);
      await pause(beat.blink === 'slow' ? HEAVY_SHUT_MS : CLOSE_MS + SHUT_MS);
    }
    narrator.stop();
    if (skipped) break;
    // Only now, unseen, does the angel move.
    render(card, beat);
    setStage(angel, ANGEL_STAGES[beat.angel]);
    stage = beat.angel;
    if (beat.mood) audio.score?.set(beat.mood);
    visuals.set({ tone: beat.tone, fx: beat.fx ?? null, heart: beat.mood?.heart });
    progress.style.width = `${((i + 1) / BEATS.length) * 100}%`;
    root.classList.remove('shut');
    root.classList.add('refocus');
    window.setTimeout(() => root.classList.remove('refocus'), 1200);
    if (beat.final) audio.score?.impact();
    if (beat.reveal) audio.score?.reveal(beat.reveal);
    const spoken = beat.voice ? await narrator.play(beat.voice) : 0;
    await hold(Math.max(holdMs(beat), spoken > 0 ? spoken * 1000 + 700 : 0));
  }

  // The eyes close one last time and open on the chapel.
  narrator.stop();
  root.classList.add('shut');
  const quiet = audio.score?.close(skipped ? 0.6 : 2.6);
  await pause(CLOSE_MS + SHUT_MS + 250);
  root.classList.add('leaving');
  await pause(1300);
  root.classList.remove('playing', 'leaving', 'shut', 'gate', 'waking', 'heavy', 'refocus');
  card.replaceChildren();
  visuals.stop();
  narrator.dispose();
  window.removeEventListener('keydown', onKey);
  root.removeEventListener('click', onClick);
  skipButton.removeEventListener('click', skip);
  if (menu) menu.inert = false;
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* Private browsing: the story plays again next time. */
  }
  document.documentElement.classList.add('prologue-seen');
  await quiet;
}

/** Short blinks before the real one: the card is unchanged, so the angel cannot have moved. */
async function preBlinks(root: HTMLElement, style: Beat['blink'], tick: () => void): Promise<void> {
  const count = style === 'double' ? 1 : style === 'flutter' ? 3 : 0;
  for (let i = 0; i < count; i++) {
    root.classList.remove('heavy');
    root.classList.add('shut');
    tick();
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    root.classList.remove('shut');
    await new Promise<void>((resolve) => setTimeout(resolve, 170 + i * 45));
  }
}

/** Before the story: the one click that lets the browser play sound. */
function renderGate(card: HTMLElement): void {
  card.className = 'prologue-card gate';
  card.innerHTML =
    EYE.replace('{0}', 'gate-eye') +
    '<span class="prologue-eyebrow">BEFORE YOU ENTER</span>' +
    '<p style="--i:0">Headphones on. Lights off.</p>' +
    '<span class="gate-prompt" style="--i:1"><svg viewBox="0 0 60 30" aria-hidden="true"><path d="M3 15C14 21 46 21 57 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10 18l-2 4M20 20l-1 4.4M30 20.6v4.4M40 20l1 4.4M50 18l2 4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>CLICK TO OPEN YOUR EYES</span>';
}

function render(card: HTMLElement, beat: Beat): void {
  card.className = `prologue-card${beat.logo ? ' logo' : ''}${beat.final ? ' final' : ''}`;
  const parts: string[] = [];
  if (beat.final) {
    // Carved letters: a small DON’T, BLINK with an open eye for its I, a red rule, one more line.
    parts.push(
      `<p class="visually-hidden">${beat.lines[0]}</p>`,
      '<div class="final-type" aria-hidden="true"><span class="final-small">DON’T</span>',
      '<span class="final-word"><img class="final-blink" src="/assets/prologue-blink.webp" alt="" width="1200" height="365" decoding="async"/></span>',
      '<i class="final-rule"></i><span class="final-under">Not even once.</span></div>',
    );
  } else {
    if (beat.logo) parts.push(`<img src="${beat.logo.src}" alt="${beat.logo.alt}" width="${beat.logo.width}" height="${beat.logo.height}"/>`);
    if (beat.eyebrow) parts.push(`<span class="prologue-eyebrow">${beat.eyebrow}</span>`);
    beat.lines.forEach((line, i) => parts.push(`<p style="--i:${i}">${line}</p>`));
    if (beat.signLogo) parts.push(`<img class="prologue-sign-logo" style="--i:${beat.lines.length + 0.6}" src="${beat.signLogo.src}" alt="${beat.signLogo.alt}" width="${beat.signLogo.width}" height="${beat.signLogo.height}"/>`);
    if (beat.sign) parts.push(`<p class="prologue-sign" style="--i:${beat.lines.length + 0.6}">${beat.sign}</p>`);
  }
  // Every string comes from BEATS and EYE above: static, trusted markup.
  card.innerHTML = parts.join('');
}

function setStage(angel: HTMLElement, stage: Stage): void {
  angel.style.setProperty('--o', String(stage.opacity));
  angel.style.setProperty('--s', String(stage.scale));
  angel.style.setProperty('--x', `${stage.x}vw`);
  angel.style.setProperty('--y', `${stage.y}vh`);
  angel.style.setProperty('--b', `${stage.blur}px`);
}

/** Long enough to read at an unhurried pace, including the staggered fade of each line. */
function holdMs(beat: Beat): number {
  if (beat.final) return 5200;
  if (beat.logo) return 2300;
  const chars = beat.lines.reduce((n, line) => n + line.replace(/<[^>]+>/g, '').length, 0) + (beat.sign?.length ?? 0);
  return Math.min(6000, Math.max(2600, 1200 + chars * 40 + beat.lines.length * 350));
}

function preload(): Promise<unknown> {
  const sources = ['/assets/prologue-angel.webp', '/assets/prologue-eye.webp', '/assets/limestone-basecolor.webp', '/assets/prologue-blink.webp', ...BEATS.flatMap((beat) => (beat.logo ? [beat.logo.src] : [])), ...BEATS.flatMap((beat) => (beat.signLogo ? [beat.signLogo.src] : []))];
  return Promise.all(
    sources.map((src) => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => undefined);
    }),
  );
}
