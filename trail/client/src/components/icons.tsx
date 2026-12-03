// Small inline icons. data-s / data-f let the button hover styles recolour strokes and fills.
type P = { size?: number };
const S = ({ size = 26, children }: P & { children: React.ReactNode }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>{children}</svg>;
export const ArrowUp = (p: P) => <S {...p}><path data-s d="M12 19V6M6 11l6-6 6 6" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" stroke="#0f1a24" /></S>;
export const StopIcon = (p: P) => <S {...p}><rect data-f x="6" y="6" width="12" height="12" rx="2.5" fill="#0f1a24" /></S>;
export const PhotoIcon = (p: P) => <S {...p}><path data-s d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" fill="none" stroke="#0f1a24" strokeWidth="2.2" strokeLinejoin="round" /><circle data-s cx="12" cy="13.2" r="3.3" fill="none" stroke="#0f1a24" strokeWidth="2.2" /></S>;
export const SoundIcon = ({ muted }: { muted?: boolean }) => <S><path data-f d="M4 9v6h4l5 4V5L8 9H4z" fill="#0f1a24" />{!muted && <path data-f d="M16 8.2a5.2 5.2 0 0 1 0 7.6l-1.2-1.2a3.5 3.5 0 0 0 0-5.2zM18.4 5.8a8.6 8.6 0 0 1 0 12.4l-1.2-1.2a6.9 6.9 0 0 0 0-10z" fill="#0f1a24" />}</S>;
export const BackIcon = () => <S><path data-s d="M15 5l-7 7 7 7" fill="none" stroke="#0f1a24" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></S>;
export const CloseIcon = ({ size = 16 }: P) => <S size={size}><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></S>;

/** Wavy circle path (the "start star" and dock gear). */
export function wavyCircle(cx: number, cy: number, r: number, amp: number, bumps: number, steps = 120) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2, rr = r + amp * Math.sin(bumps * t);
    d += (i ? 'L' : 'M') + (cx + rr * Math.cos(t)).toFixed(2) + ' ' + (cy + rr * Math.sin(t)).toFixed(2);
  }
  return d + 'Z';
}
export const PlusIcon = (p: { size?: number }) => <svg viewBox="0 0 24 24" width={p.size ?? 24} height={p.size ?? 24} aria-hidden><path data-s d="M12 5v14M5 12h14" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" /></svg>;
