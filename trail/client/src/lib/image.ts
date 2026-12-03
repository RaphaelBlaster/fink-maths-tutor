/** Shrinks a photo so its longest side is at most `max` px and returns a JPEG data URL (keeps uploads small). */
export function downscaleImage(file: File, max = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('That file is not a picture. Choose a photo.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d');
      if (!ctx) { reject(new Error("Couldn't read that photo. Try another one.")); return; }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that photo. Try another one.")); };
    img.src = url;
  });
}

/** Shrinks a saved photo (data URL) to at most `max` px and JPEG quality 0.7, so chat history stays small. */
export function shrinkDataUrl(url: string, max = 1000): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k) || 1; c.height = Math.round(img.height * k) || 1;
      const g = c.getContext('2d');
      if (!g) { resolve(url); return; }
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}
