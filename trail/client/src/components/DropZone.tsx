import { useRef, useState } from 'react';
import { Button } from './ui';
import { PhotoIcon, CloseIcon } from './icons';
import { downscaleImage } from '../lib/image';

/** Photo picker: drop zone + "Choose photo" + "Take photo" (phone camera) + preview. Photos are downscaled to 1600 px. */
export function DropZone({ photo, onPhoto, disabled, big }: { photo: string | null; onPhoto: (url: string | null) => void; disabled?: boolean; big?: boolean }) {
  const pick = useRef<HTMLInputElement>(null), cam = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const take = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setBusy(true);
    try { onPhoto(await downscaleImage(f)); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't read that photo."); }
    setBusy(false);
  };
  return (
    <div className={`dz ${big ? 'big' : ''} ${over ? 'over' : ''} ${disabled ? 'off' : ''}`}
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) void take(e.dataTransfer.files[0]); }}>
      {photo ? (
        <div className="dz-preview">
          <img src={photo} alt="Your attempt" />
          <button type="button" className="thumb-x" aria-label="Remove photo" onClick={() => onPhoto(null)}><CloseIcon /></button>
        </div>
      ) : (
        <div className="dz-empty">
          <span className="dz-icon" aria-hidden><PhotoIcon size={big ? 44 : 32} /></span>
          <strong className="dz-title">{big ? 'Snap your working' : 'Drop your photo here'}</strong>
          <span className="dz-sub">{busy ? 'Reading the photo…' : 'Drop a photo, or choose one'}</span>
        </div>
      )}
      <div className="dz-actions">
        <Button size="small" disabled={disabled} onClick={() => pick.current?.click()} label="Choose photo">Choose photo</Button>
        <span className="only-phone"><Button size="small" disabled={disabled} onClick={() => cam.current?.click()} label="Take photo">Take photo</Button></span>
      </div>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
      {err && <p className="field-err" role="alert">{err}</p>}
    </div>
  );
}
