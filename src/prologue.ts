// The opening: the story behind Blinkless, told between blinks. The stone angel
// behind the words comes closer only while the eyes are shut, never while it is
// watched, as in the game. Its sound is in src/prologue-score.ts.

import { PrologueScore,type PrologueMood } from './prologue-score';

type Beat = {
  /** Small capitals above the lines: a year, a time. */
  eyebrow?: string;
  /** Static, trusted markup (only <em>). */
  lines: string[];
  /** A team or designer mark above the lines. */
  logo?: { src: string; alt: string; width: number; height: number };
  /** A handwritten signature under the lines. */
  sign?: string;
  /** The last card: carved letters, alone, after a breath of silence. */
  final?: boolean;
  /** Index into ANGEL_STAGES: how close the angel stands. */
  angel: number;
  /** What changes in the sound as this card opens. */
  mood?: PrologueMood;
  /** Seconds after the card opens for the cold sting of something gone. */
  reveal?: number;
};

type Stage = { opacity: number; scale: number; x: number; y: number; blur: number };

const BEATS: Beat[] = [
  { logo: { src: '/assets/chronostrider-logo.webp', alt: 'Team ChronoStrider', width: 455, height: 144 }, lines: ['TEAM CHRONOSTRIDER PRESENTS'], angel: 0, mood: { box: 1 } },
  { logo: { src: '/assets/atlasrox-logo.webp', alt: 'AtlasRoX', width: 240, height: 96 }, lines: ['A STORY FROM ITS DESIGNER'], angel: 0 },
  { eyebrow: '2007', lines: ['I was four years old', 'the first time I saw them.'], angel: 0 },
  { lines: ['An episode of <em>Doctor Who</em> called <em>Blink</em>.', 'A stone angel in a garden, its face in its hands.'], angel: 1 },
  { lines: ['Every time she looked away,', 'it was closer.'], angel: 2 },
  // The music box stops dead on the warning.
  { lines: ['A man on a television warned her:', '“Don’t blink.”'], angel: 3, mood: { box: 0 } },
  { lines: ['That night I didn’t sleep.', 'I kept my eyes on the dark corner of my room.', 'I knew what happens when you close them.'], angel: 4, mood: { tick: true, breath: true } },
  { eyebrow: 'YEARS LATER', lines: ['I learned where they began.', 'Steven Moffat, who wrote them, once found a weeping angel', 'inside a chained-up graveyard in Dorset.'], angel: 5, mood: { tick: false, breath: false, bed: 'dark' } },
  { lines: ['Long after, he went back with his son.', 'The warning sign was still there.', 'The angel was gone.'], angel: 6, reveal: 1.25 },
  { lines: ['And one day, years after that sleepless night,', 'I saw one again. I told myself it was only stone.', 'I still didn’t look away.'], angel: 7, mood: { bed: 'vigil', heart: 60 } },
  { lines: ['So we built a chapel', 'and filled it with them.'], angel: 8, mood: { heart: 76 } },
  // The lullaby comes back, winding down and out of tune.
  { lines: ['This is the fear that kept a four-year-old awake.', 'Now it is yours.'], sign: 'AtlasRoX', angel: 9, mood: { heart: 96, box: 2 } },
  { lines: ['Don’t blink.'], final: true, angel: 10 },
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
const ADVANCE_KEYS = ['Space', 'Enter', 'ArrowRight'];

let running: Promise<void> | null = null;

export function prologueSeen(): boolean {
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
      root.classList.add('shut');
      const next = ANGEL_STAGES[beat.angel];
      audio.score?.blink(beat.angel !== stage && next.opacity > 0 ? { pan: next.x / 30, near: beat.angel / (ANGEL_STAGES.length - 1), first: stage === 0 } : null);
      await pause(CLOSE_MS + SHUT_MS);
    }
    if (skipped) break;
    // Only now, unseen, does the angel move.
    render(card, beat);
    setStage(angel, ANGEL_STAGES[beat.angel]);
    stage = beat.angel;
    if (beat.mood) audio.score?.set(beat.mood);
    progress.style.width = `${((i + 1) / BEATS.length) * 100}%`;
    root.classList.remove('shut');
    if (beat.final) audio.score?.impact();
    if (beat.reveal) audio.score?.reveal(beat.reveal);
    await hold(holdMs(beat));
  }

  // The eyes close one last time and open on the chapel.
  root.classList.add('shut');
  const quiet = audio.score?.close(skipped ? 0.6 : 2.6);
  await pause(CLOSE_MS + SHUT_MS + 250);
  root.classList.add('leaving');
  await pause(1300);
  root.classList.remove('playing', 'leaving', 'shut', 'gate', 'waking');
  card.replaceChildren();
  window.removeEventListener('keydown', onKey);
  root.removeEventListener('click', onClick);
  skipButton.removeEventListener('click', skip);
  if (menu) menu.inert = false;
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* Private browsing: the story plays again next time. */
  }
  document.documentElement.classList.add('prologue-seen');
  await quiet;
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
      `<span class="final-word"><span>B</span><span>L</span>${EYE.replace('{0}', 'final-eye')}<span>N</span><span>K</span></span>`,
      '<i class="final-rule"></i><span class="final-under">Not even once.</span></div>',
    );
  } else {
    if (beat.logo) parts.push(`<img src="${beat.logo.src}" alt="${beat.logo.alt}" width="${beat.logo.width}" height="${beat.logo.height}"/>`);
    if (beat.eyebrow) parts.push(`<span class="prologue-eyebrow">${beat.eyebrow}</span>`);
    beat.lines.forEach((line, i) => parts.push(`<p style="--i:${i}">${line}</p>`));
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
  if (beat.logo) return 2800;
  const chars = beat.lines.reduce((n, line) => n + line.replace(/<[^>]+>/g, '').length, 0) + (beat.sign?.length ?? 0);
  return Math.min(7000, Math.max(2800, 1400 + chars * 45 + beat.lines.length * 450));
}

function preload(): Promise<unknown> {
  const sources = ['/assets/prologue-angel.webp', '/assets/prologue-eye.webp', '/assets/limestone-basecolor.webp', ...BEATS.flatMap((beat) => (beat.logo ? [beat.logo.src] : []))];
  return Promise.all(
    sources.map((src) => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => undefined);
    }),
  );
}
