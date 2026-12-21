/* HAREM strip: layouts and the renderer that turns photos into a finished strip. */

const rows = (n, y, step, make) => Array.from({ length: n }, (_, i) => make(y + i * step));
const LAYOUTS = {
  classic:  { name: 'Classic four', w: 640, h: 1910, slots: rows(4, 40, 424, y => [40, y, 560, 400]), foot: [40, 1712, 560, 198] },
  triple:   { name: 'Big three', w: 640, h: 1950, slots: rows(3, 40, 584, y => [40, y, 560, 560]), foot: [40, 1768, 560, 182] },
  grid:     { name: 'Window', w: 1240, h: 1440, slots: [[40, 40, 568, 568], [632, 40, 568, 568], [40, 632, 568, 568], [632, 632, 568, 568]], foot: [40, 1200, 1160, 240] },
  six:      { name: 'Six pack', w: 1240, h: 1600, slots: rows(3, 40, 450, y => [[40, y, 568, 426], [632, y, 568, 426]]).flat(), foot: [40, 1366, 1160, 234] },
  postcard: { name: 'Postcard', w: 1800, h: 1240, slots: [[40, 40, 1080, 1160], [1150, 40, 610, 450], [1150, 520, 610, 450]], foot: [1150, 975, 610, 240] },
  solo:     { name: 'Solo shot', w: 1000, h: 1210, slots: [[40, 40, 920, 920]], foot: [40, 960, 920, 250] }
};

const layoutIcon = id => {
  const l = LAYOUTS[id], c = [INK.berry, INK.sky, INK.lime, INK.yellow, INK.orange, INK.pink];
  return `<svg viewBox="0 0 ${l.w} ${l.h}" aria-hidden="true"><rect width="${l.w}" height="${l.h}" rx="40" fill="#fff"/>${
    l.slots.map(([x, y, w, h], i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="30" fill="${c[i]}"/>`).join('')
  }<rect x="${l.foot[0] + l.foot[2] * .2}" y="${l.foot[1] + l.foot[3] * .36}" width="${l.foot[2] * .6}" height="${l.foot[3] * .28}" rx="30" fill="${INK.blue}"/></svg>`;
};

/* Draw source into a box, cropping to fill it. */
function drawCover(ctx, src, x, y, w, h) {
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, k = Math.max(w / sw, h / sh);
  ctx.drawImage(src, (sw - w / k) / 2, (sh - h / k) / 2, w / k, h / k, x, y, w, h);
}

/* A duo shot keeps two pictures, one per person, so every layout can seat them side by side. */
function drawShot(ctx, shot, x, y, w, h) {
  if (!shot.parts) return drawCover(ctx, shot.canvas, x, y, w, h);
  shot.parts.forEach((p, i) => drawCover(ctx, p, x + i * w / 2, y, w / 2, h));
  drawSeam(ctx, x, y, w, h);
}
function drawSeam(ctx, x, y, w, h) { ctx.fillStyle = INK.cream; ctx.fillRect(x + w / 2 - w * .006, y, w * .012, h); }

const photoCache = new Map();
function filteredPhoto(shot, w, h, filter) {
  const key = [shot.id, w, h, filter].join();
  if (!photoCache.has(key)) {
    if (photoCache.size > 36) photoCache.delete(photoCache.keys().next().value);
    const c = makeCanvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true });
    drawShot(ctx, shot, 0, 0, w, h);
    applyFilter(ctx, w, h, filter);
    photoCache.set(key, c);
  }
  return photoCache.get(key);
}

/* If a layout needs more photos than were taken, the ones we have repeat. */
function photosFor(shots, count) {
  const have = shots.filter(Boolean);
  let n = 0;
  return Array.from({ length: count }, (_, i) => shots[i] || have[n++ % have.length]);
}

function fitText(ctx, text, x, y, maxW, size, [fill, inner, outer]) {
  ctx.font = `${size}px Shrikhand`;
  const width = ctx.measureText(text).width;
  if (width > maxW) size *= maxW / width;
  ctx.font = `${size}px Shrikhand`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  [[outer, .42], [inner, .24]].forEach(([c, k]) => { ctx.strokeStyle = c; ctx.lineWidth = size * k; ctx.strokeText(text, x, y); });
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

/* Everything except the stickers. */
function drawBase(ctx, d, shots, k = 1) {   // k: pixels per layout unit, so exports are sharper
  const l = LAYOUTS[d.layout], [, paint, ink] = PAPERS[d.paper], shape = FRAMES[d.frame][1];
  ctx.clearRect(0, 0, l.w, l.h);
  paint(ctx, l.w, l.h);
  const photos = photosFor(shots, l.slots.length);
  l.slots.forEach(([x, y, w, h], i) => {
    const p = new Path2D();
    shape(p, x, y, w, h);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink[2]; ctx.lineWidth = 22; ctx.stroke(p);
    ctx.strokeStyle = ink[1]; ctx.lineWidth = 12; ctx.stroke(p);
    ctx.save(); ctx.clip(p);
    if (photos[i]) ctx.drawImage(filteredPhoto(photos[i], Math.round(w * k), Math.round(h * k), d.filter), x, y, w, h);
    else { ctx.fillStyle = INK.pale; ctx.fillRect(x, y, w, h); }
    ctx.restore();
  });
  const [fx, fy, fw, fh] = l.foot, cx = fx + fw / 2;
  const line = [d.caption.trim(), d.date ? dateLabel() : ''].filter(Boolean).join('  ');
  const top = fy + 14, room = fh - 30;
  if (line) {
    drawLogo(ctx, cx, top + room * .33, Math.min(room * .62, fw * .28), ink);
    fitText(ctx, line, cx, top + room * .81, fw * .92, Math.min(room * .24, 54), ink);
  } else drawLogo(ctx, cx, top + room * .5, Math.min(room * .82, fw * .28), ink);
}

function drawSticker(ctx, s, l) {
  const sp = sprites[s.id], w = s.size * Math.sqrt(sp.width / sp.height), h = w * sp.height / sp.width;
  ctx.save();
  ctx.translate(s.x * l.w, s.y * l.h); ctx.rotate(s.rot);
  ctx.drawImage(sp, -w / 2, -h / 2, w, h);
  ctx.restore();
}
const stickerBox = s => { const sp = sprites[s.id], w = s.size * Math.sqrt(sp.width / sp.height); return [w, w * sp.height / sp.width]; };

function renderStrip(d, shots) {
  const l = LAYOUTS[d.layout], k = l.w > 1200 ? 1.5 : 2, c = makeCanvas(l.w * k, l.h * k), ctx = c.getContext('2d');
  ctx.scale(k, k);
  drawBase(ctx, d, shots, k);
  d.stickers.forEach(s => drawSticker(ctx, s, l));
  return c;
}

const two = n => String(n).padStart(2, '0');
function dateLabel(t = new Date()) { return `${t.getFullYear()}.${two(t.getMonth() + 1)}.${two(t.getDate())}`; }
