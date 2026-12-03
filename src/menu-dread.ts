// Title-screen unease: a vigil clock that keeps ticking, a title that drifts
// toward you in candlelight and shifts when you stop watching it, and an Enter
// slab whose carved eye notices you.

const LOOK_AWAY_MS = 4500;

export function startMenuDread(): void {
  const menu = document.getElementById('menu');
  const clock = document.getElementById('vigil-clock');
  const heading = document.querySelector<HTMLElement>('h1.title');
  const title = document.getElementById('title-art');
  if (!menu || !clock || !heading || !title) return;

  startClock(clock);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const onMenu = () => !menu.classList.contains('hidden');
  const pointer = { x: 0, y: 0 };
  document.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = e.clientY / innerHeight - 0.5;
  });

  animateTitle(heading, pointer, onMenu);
  shiftWhenUnwatched(title, onMenu);
  wakeTheEye(menu, onMenu);
}

function startClock(clock: HTMLElement): void {
  const start = performance.now();
  const base = 3 * 3600 + 17 * 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const tick = () => {
    const s = base + Math.floor((performance.now() - start) / 1000);
    clock.textContent = `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  };
  tick();
  setInterval(tick, 1000);
}

// Slow parallax tilt toward the cursor, and an irregular candle flicker.
function animateTitle(heading: HTMLElement, pointer: { x: number; y: number }, onMenu: () => boolean): void {
  let x = 0;
  let y = 0;
  let gust = 0;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    if (!onMenu()) return;
    x += (pointer.x - x) * 0.035;
    y += (pointer.y - y) * 0.035;
    heading.style.transform =
      `perspective(1100px) rotateY(${(x * 7).toFixed(3)}deg) rotateX(${(-y * 5).toFixed(3)}deg) ` +
      `translate3d(${(x * 10).toFixed(2)}px,${(y * 6).toFixed(2)}px,0)`;
    // Layered sines read as a living flame; rare gusts make it gutter.
    if (Math.random() < 0.004) gust = 1;
    gust *= 0.94;
    const s = t / 1000;
    const flame = 0.62 + Math.sin(s * 2.1) * 0.08 + Math.sin(s * 5.7 + 1.3) * 0.05 + Math.sin(s * 13.1) * 0.025 - gust * 0.35;
    heading.style.setProperty('--flicker', Math.max(0.15, flame).toFixed(3));
  };
  requestAnimationFrame(frame);
}

// Moves only while unobserved: the change is instant, never animated.
function shiftWhenUnwatched(title: HTMLElement, onMenu: () => boolean): void {
  let watching = true;
  let awaySince = 0;
  let moves = 0;

  const shift = () => {
    if (!onMenu()) return;
    moves++;
    const dx = Math.min(1 + moves * 1.4, 7) * (moves % 2 ? 1 : -0.6);
    const dy = Math.min(0.6 + moves * 0.8, 4);
    const rot = (moves % 2 ? 0.35 : -0.25) * Math.min(moves, 3);
    title.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
  };

  document.addEventListener('pointermove', (e) => {
    if (e.clientX < innerWidth * 0.5) {
      watching = true;
    } else if (watching) {
      watching = false;
      awaySince = performance.now();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      watching = false;
      shift();
    } else {
      watching = true;
    }
  });
  setInterval(() => {
    if (!watching && awaySince && performance.now() - awaySince > LOOK_AWAY_MS) {
      shift();
      awaySince = 0;
    }
  }, 500);
}

// The Enter slab: your cursor is a candle on its stone, the eye follows you in
// small saccades, wakes when the chapel is ready, and sometimes opens alone.
function wakeTheEye(menu: HTMLElement, onMenu: () => boolean): void {
  const button = document.getElementById('begin') as HTMLButtonElement | null;
  const label = document.getElementById('begin-label');
  const look = button?.querySelector<SVGGElement>('.enter-eye .look');
  if (!button || !label || !look) return;

  button.addEventListener('pointermove', (e) => {
    const r = button.getBoundingClientRect();
    button.style.setProperty('--mx', `${e.clientX - r.left}px`);
    button.style.setProperty('--my', `${e.clientY - r.top}px`);
  });

  // Saccades: the eye re-targets in jumps at irregular intervals, not smoothly.
  let px = innerWidth / 2;
  let py = innerHeight / 2;
  document.addEventListener('pointermove', (e) => {
    px = e.clientX;
    py = e.clientY;
  });
  const saccade = () => {
    setTimeout(saccade, 120 + Math.random() * 260);
    if (!onMenu()) return;
    const r = button.getBoundingClientRect();
    const dx = px - (r.right - 24 - 29);
    const dy = py - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    const reach = Math.min(d / 140, 1);
    const jitter = () => (Math.random() - 0.5) * 0.5;
    look.style.transform = `translate(${((dx / d) * 4.2 * reach + jitter()).toFixed(2)}px,${((dy / d) * 2.6 * reach + jitter()).toFixed(2)}px)`;
  };
  saccade();

  // Each new loading line surfaces out of a blur.
  new MutationObserver(() => {
    label.animate(
      [
        { opacity: 0, filter: 'blur(6px)', transform: 'translateY(5px)' },
        { opacity: 1, filter: 'blur(0)', transform: 'none' },
      ],
      { duration: 1000, easing: 'cubic-bezier(.16,1,.3,1)' },
    );
  }).observe(label, { childList: true, characterData: true, subtree: true });

  const open = (ms: number) => {
    button.classList.add('peek');
    setTimeout(() => button.classList.remove('peek'), ms);
  };

  // The moment the chapel is ready, the eye opens and holds your gaze.
  new MutationObserver(() => {
    if (!button.disabled) setTimeout(() => open(2200), 700);
  }).observe(button, { attributes: true, attributeFilter: ['disabled'] });

  const peek = () => {
    setTimeout(peek, 6000 + Math.random() * 8000);
    const idle = !button.disabled && !button.matches(':hover') && onMenu() && !document.hidden;
    if (!idle) return;
    // Mostly a quick glance; occasionally a long, still stare.
    open(Math.random() < 0.25 ? 2600 + Math.random() * 1200 : 650 + Math.random() * 500);
  };
  setTimeout(peek, 7000);

  menu.addEventListener('pointerdown', () => {
    if (button.classList.contains('peek')) button.classList.remove('peek');
  });
}
