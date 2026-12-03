import { useEffect } from 'react';

/** Full-screen photo. Esc or a click anywhere closes it. */
export function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Your photo, full screen" onClick={onClose}>
      <img src={src} alt="Your photo, full screen" />
      <button className="lightbox-x" aria-label="Close photo" onClick={onClose}>✕</button>
    </div>
  );
}
