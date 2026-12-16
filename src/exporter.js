// 300DPI 导出：页面对象换高清源 → multiplier=2 出图（874×1240 ×2 = 1748×2480 = A5@300dpi）→ 合成水印

import { getPhotoHigh } from "./photostore.js";

export async function exportPageImage(canvas, { watermark = true, type = "png", quality } = {}) {
  const photos = canvas.getObjects().filter((o) => o.kind === "photo" && o.photoId);
  const restore = [];
  for (const p of photos) {
    const old = p.getSrc();
    const high = await getPhotoHigh(p.photoId);
    if (high) {
      // 换高清源后按新旧尺寸比例重算 scale/crop，保持视觉几何不变
      const oldW = p.width, oldH = p.height;
      const oldSX = p.scaleX, oldSY = p.scaleY;
      const oldCX = p.cropX ?? 0, oldCY = p.cropY ?? 0;
      await p.setSrc(high);
      const kw = oldW / p.width, kh = oldH / p.height;
      p.set({ scaleX: oldSX * kw, scaleY: oldSY * kh, cropX: oldCX / kw, cropY: oldCY / kh });
      restore.push([p, old]);
    }
  }
  canvas.requestRenderAll();
  const raw = canvas.toDataURL({ format: type, multiplier: 2, quality });
  const out = watermark ? await applyWatermark(raw, type, quality) : raw;
  for (const [p, old] of restore) {
    const curW = p.width, curH = p.height;
    const sX = p.scaleX, sY = p.scaleY;
    const cX = p.cropX ?? 0, cY = p.cropY ?? 0;
    await p.setSrc(old);
    const kw = curW / p.width, kh = curH / p.height;
    p.set({ scaleX: sX * kw, scaleY: sY * kh, cropX: cX / kw, cropY: cY / kh });
  }
  canvas.requestRenderAll();
  return out;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function applyWatermark(dataUrl, type = "png", quality) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas");
      c.width = im.width;
      c.height = im.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0);

      const w = c.width;
      const h = c.height;
      const bw = w * 0.46;
      const bh = h * 0.042;
      const x = w - bw - w * 0.03;
      const y = h - bh - h * 0.022;
      ctx.save();
      ctx.globalAlpha = 0.92;
      roundRectPath(ctx, x, y, bw, bh, bh / 2);
      ctx.fillStyle = "rgba(255,253,248,0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(194,94,94,0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#c25e5e";
      ctx.font = `600 ${Math.round(bh * 0.5)}px Caveat, cursive`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("shibook · trial version", x + bw / 2, y + bh / 2 + 1);
      ctx.restore();

      // fabric format 名（"png"/"jpeg"）→ canvas MIME
      resolve(c.toDataURL(type === "jpeg" ? "image/jpeg" : "image/png", quality));
    };
    im.src = dataUrl;
  });
}

export function download(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
