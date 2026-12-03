// Motion helpers. Behaviour measured from Design Quiz (Caffè Design) and rewritten here.

/** "elastic" out ease, period 0.3: overshoots to ~1.37 at 15% and settles by 100% (measured). */
export const elasticOut = (t: number) =>
  t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin(((t - 0.075) * (2 * Math.PI)) / 0.3) + 1;
export const easeIn = (t: number) => t * t;

/** Tween one numeric field of an object; a newer tween on the same object cancels the older one. */
export function tween(
  obj: { _tid?: number } & Record<string, number | undefined>,
  key: string,
  to: number,
  seconds: number,
  ease: (t: number) => number,
  onUpdate: () => void,
) {
  const from = obj[key] ?? 0;
  const t0 = performance.now();
  const id = (obj._tid = (obj._tid ?? 0) + 1);
  const step = (now: number) => {
    if (obj._tid !== id) return;
    const t = Math.min(1, (now - t0) / (seconds * 1000));
    obj[key] = from + (to - from) * ease(t);
    onUpdate();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Critically damped spring (SmoothDamp). Same constants as the reference: smooth time 0.2 s, step 0.016 s. */
export function smoothDamp(o: Record<string, number>, key: string, target: number, smoothTime = 0.2, dt = 0.016) {
  const vk = 'v_' + key;
  o[vk] = o[vk] ?? 0;
  if (Math.abs(o[key] - target) <= 0.001) { o[key] = target; return; }
  const omega = 2 / Math.max(1e-4, smoothTime);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = o[key] - target;
  const temp = (o[vk] + omega * change) * dt;
  o[vk] = (o[vk] - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  if ((target - o[key] > 0) === (out > target)) { out = target; o[vk] = (out - target) / dt; }
  o[key] = out;
}

/** Global mouse, damped every frame. Touch devices get no mouse-follow (as in the reference). */
export const mouse = { x: 0, y: 0, moved: false, down: false };
export const damped: Record<string, number> = { x: 0, y: 0 };
export const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
export const reducedMotion = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

type FrameFn = (spx: number, spy: number, vx: number, vy: number, now: number) => void;
const subscribers = new Set<FrameFn>();
export function onFrame(fn: FrameFn) { subscribers.add(fn); return () => { subscribers.delete(fn); }; }

if (typeof window !== 'undefined') {
  addEventListener('mousemove', (e) => { mouse.moved = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  const loop = (now: number) => {
    smoothDamp(damped, 'x', mouse.x); smoothDamp(damped, 'y', mouse.y);
    const spx = (damped.x / innerWidth) * 2 - 1, spy = (damped.y / innerHeight) * 2 - 1;
    subscribers.forEach((f) => f(spx, spy, damped.v_x ?? 0, damped.v_y ?? 0, now));
    requestAnimationFrame(loop);
  };
  if (!isTouch && !reducedMotion) requestAnimationFrame(loop);
}

/** Four-star burst at a point (generator from the reference: base angle random, 4 × 90° ± 10°). */
const STARS = [
  '<path d="M12 1 C13 8 16 11 23 12 C16 13 13 16 12 23 C11 16 8 13 1 12 C8 11 11 8 12 1Z" fill="#d4ff4a" stroke="#0f1a24" stroke-width="1.5" stroke-linejoin="round"/>',
  '<path d="M12 2 L14.6 9 L22 9.3 L16.2 14 L18.2 21.4 L12 17.2 L5.8 21.4 L7.8 14 L2 9.3 L9.4 9Z" fill="#00d4ff" stroke="#0f1a24" stroke-width="1.5" stroke-linejoin="round"/>',
];
export function burst(x: number, y: number) {
  if (reducedMotion) return;
  const b = document.createElement('div');
  b.className = 'click-effect';
  b.style.left = x + 'px'; b.style.top = y + 'px';
  const base = Math.random() * 360;
  for (let t = 0; t < 4; t++) {
    const angle = base + t * 90 + (Math.random() * 20 - 10);
    b.insertAdjacentHTML('beforeend',
      `<svg viewBox="0 0 24 24" style="--angle:${angle}deg;--distance:${50 + Math.random() * 30}px;--scale:${1.6 + Math.random() * 0.4};--delay:${t * 0.015}s;--rotation:${Math.random() * 360}deg">${STARS[Math.random() > 0.5 ? 1 : 0]}</svg>`);
  }
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 600);
}
