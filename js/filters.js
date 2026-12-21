/* HAREM filters. One pixel pipeline is used for the live preview and the final strip,
   so what people see in the booth is exactly what they download. */

const FILTERS = {
  none:    { name: 'Bare' },
  sugar:   { name: 'Sugar', bright: 1.1, contrast: .9, sat: 1.05, tint: [255, 190, 214, .16], glow: .1 },
  cola:    { name: 'Cola', bright: 1.04, contrast: .95, sat: .85, tint: [226, 138, 48, .22], grain: 16, vignette: .3 },
  pop:     { name: 'Cherry pop', contrast: 1.18, sat: 1.6 },
  flash:   { name: 'Party flash', bright: 1.07, contrast: 1.24, sat: 1.08, vignette: .6 },
  news:    { name: 'Newsprint', contrast: 1.25, sat: 0, grain: 26 },
  blue:    { name: 'Blueberry', contrast: 1.15, duo: ['#0b3f8c', '#f8efd9'] },
  jam:     { name: 'Jam', contrast: 1.15, duo: ['#9c0f42', '#ffe3d6'] },
  comic:   { name: 'Comic', contrast: 1.1, sat: 1.5, halftone: true },
  tape:    { name: 'Home video', contrast: .96, sat: 1.25, shift: true, tint: [90, 120, 255, .08], grain: 14 }
};

const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function applyFilter(ctx, w, h, id) {
  const f = FILTERS[id];
  if (!f || id === 'none') return;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const src = f.shift ? new Uint8ClampedArray(d) : null;
  const bright = f.bright ?? 1, con = f.contrast ?? 1, sat = f.sat ?? 1;
  const [tr, tg, tb, ta] = f.tint || [0, 0, 0, 0];
  const duo = f.duo && f.duo.map(hexRGB);
  const shift = Math.max(2, Math.round(w / 110)), cell = Math.max(4, w / 84), line = Math.max(2, Math.round(h / 150));
  const cx = w / 2, cy = h / 2, maxD = cx * cx + cy * cy;
  let seed = 1234567;

  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (src) {
        r = src[i + (x + shift < w ? shift * 4 : 0)];
        b = src[i + 2 - (x >= shift ? shift * 4 : 0)];
      }
      r = (r * bright - 128) * con + 128; g = (g * bright - 128) * con + 128; b = (b * bright - 128) * con + 128;
      let lum = .2126 * r + .7152 * g + .0722 * b;
      if (duo) {
        const t = Math.max(0, Math.min(1, lum / 255));
        r = duo[0][0] + (duo[1][0] - duo[0][0]) * t;
        g = duo[0][1] + (duo[1][1] - duo[0][1]) * t;
        b = duo[0][2] + (duo[1][2] - duo[0][2]) * t;
      } else {
        r = lum + (r - lum) * sat; g = lum + (g - lum) * sat; b = lum + (b - lum) * sat;
      }
      if (ta) { r += (tr - r) * ta; g += (tg - g) * ta; b += (tb - b) * ta; }
      if (f.glow) { const k = Math.max(0, lum - 120) / 135 * f.glow * 255; r += k; g += k; b += k; }
      if (f.halftone) {
        r = Math.round(r / 51) * 51; g = Math.round(g / 51) * 51; b = Math.round(b / 51) * 51;
        const u = ((x + y) / cell) % 1 - .5, v = ((x - y + h) / cell) % 1 - .5;
        const size = Math.max(0, 1 - lum / 190) * .62;
        if (u * u + v * v < size * size) { r *= .42; g *= .3; b *= .5; }
      }
      if (src && y % (line * 2) < line) { r *= .9; g *= .9; b *= .92; }
      if (f.vignette) {
        const q = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / maxD, k = 1 - q * q * f.vignette;
        r *= k; g *= k; b *= k;
      }
      if (f.grain) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const n = ((seed >> 16) / 32768 - .5) * f.grain; r += n; g += n; b += n;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  ctx.putImageData(img, 0, 0);
}
