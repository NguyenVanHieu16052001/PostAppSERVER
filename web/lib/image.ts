const MAX_W = 576; // full printable width of an 80 mm head at 203 dpi
const MAX_H = 1200;

async function toCanvas(src: Blob | string) {
  const img = new Image();
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    img.src = url;
    await img.decode();
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
  const w0 = img.naturalWidth || MAX_W;
  const h0 = img.naturalHeight || MAX_W;
  const k = Math.min(1, MAX_W / w0, MAX_H / h0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w0 * k));
  canvas.height = Math.max(1, Math.round(h0 * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; // transparent areas print as paper
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

/** Shrinks a picture and drops colour, keeping enough detail to re-adjust later. */
export async function importImage(file: Blob): Promise<string> {
  const { canvas, ctx } = await toCanvas(file);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Turns the picture pure black and white. "photo" dithers so shades survive. */
export async function toBlackWhite(original: string, mode: "logo" | "photo", threshold: number): Promise<string> {
  const { canvas, ctx } = await toCanvas(original);
  const { width: w, height: h } = canvas;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = g[i] < threshold ? 0 : 255;
      if (mode === "photo") {
        const err = g[i] - v;
        if (x + 1 < w) g[i + 1] += (err * 7) / 16;
        if (y + 1 < h) {
          if (x > 0) g[i + w - 1] += (err * 3) / 16;
          g[i + w] += (err * 5) / 16;
          if (x + 1 < w) g[i + w + 1] += err / 16;
        }
      }
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}
