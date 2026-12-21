/* HAREM art: logo, stickers, papers and photo frames. Everything is drawn from code. */

const INK = {
  crimson: '#b3174f', berry: '#d13a58', tomato: '#d2402a', blue: '#0c5aa6', sky: '#1f8bff',
  pale: '#90cffd', lime: '#aeca4c', leaf: '#2f7d3b', yellow: '#ecd84c', orange: '#ee7f31',
  pink: '#f79ac0', cream: '#f8efd9', paper: '#f7f6f3', night: '#1c1a3a'
};

/* ---------- Logo: solid letter bodies plus thin slits ---------- */
const LOGO = {
  w: 584, h: 130,
  letters: [
    [0,   'M12 0H92Q104 0 104 12V118Q104 130 92 130H12Q0 130 0 118V12Q0 0 12 0Z'],
    [111, 'M0 118V54Q0 0 52 0Q104 0 104 54V118Q104 130 92 130H12Q0 130 0 118Z'],
    [222, 'M12 0H60Q104 0 104 36Q104 58 92 66Q104 74 104 96V118Q104 130 92 130H12Q0 130 0 118V12Q0 0 12 0Z'],
    [333, 'M30 0H84Q96 0 96 12V34Q92 43 96 52V78Q92 87 96 96V118Q96 130 84 130H30Q0 130 0 100V30Q0 0 30 0Z'],
    [436, 'M0 118V42Q0 0 40 0Q64 0 74 15Q84 0 108 0Q148 0 148 42V118Q148 130 136 130H12Q0 130 0 118Z']
  ],
  slits: ['M52 -6V48', 'M52 84V136', 'M163 100V136', 'M262 36H286', 'M274 98V136',
          'M385 43H436', 'M385 87H436', 'M485 52V136', 'M535 52V136'],
  lens: [163, 54]
};

function logoSVG(fill = INK.berry, inner = INK.cream, outer = INK.blue) {
  const body = LOGO.letters.map(([x, d]) => `<path transform="translate(${x})" d="${d}"/>`).join('');
  const [lx, ly] = LOGO.lens;
  return `<svg viewBox="-24 -24 632 178" aria-hidden="true" focusable="false">
    <g fill="${outer}" stroke="${outer}" stroke-width="42" stroke-linejoin="round">${body}</g>
    <g fill="${inner}" stroke="${inner}" stroke-width="22" stroke-linejoin="round">${body}</g>
    <g fill="${fill}">${body}</g>
    <path d="${LOGO.slits.join('')}" stroke="${inner}" stroke-width="10" stroke-linecap="round" fill="none"/>
    <g class="lens"><circle cx="${lx}" cy="${ly}" r="25" fill="${inner}"/><circle cx="${lx}" cy="${ly}" r="19" fill="${outer}"/>
    <circle cx="${lx}" cy="${ly}" r="10" fill="${INK.yellow}"/><circle cx="${lx + 6}" cy="${ly - 7}" r="4" fill="#fff"/></g></svg>`;
}

function drawLogo(ctx, cx, cy, height, [fill, inner, outer]) {
  const k = height / 178;
  ctx.save();
  ctx.translate(cx - 292 * k, cy - 65 * k);
  ctx.scale(k, k);
  ctx.lineJoin = ctx.lineCap = 'round';
  const pass = (color, width) => LOGO.letters.forEach(([x, d]) => {
    const p = new Path2D(d);
    ctx.save(); ctx.translate(x, 0);
    ctx.fillStyle = ctx.strokeStyle = color; ctx.fill(p);
    if (width) { ctx.lineWidth = width; ctx.stroke(p); }
    ctx.restore();
  });
  pass(outer, 42); pass(inner, 22); pass(fill, 0);
  ctx.strokeStyle = inner; ctx.lineWidth = 10; ctx.stroke(new Path2D(LOGO.slits.join('')));
  const dot = (r, c, dx = 0, dy = 0) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(LOGO.lens[0] + dx, LOGO.lens[1] + dy, r, 0, 7); ctx.fill();
  };
  dot(25, inner); dot(19, outer); dot(10, INK.yellow); dot(4, '#fff', 6, -7);
  ctx.restore();
}

/* ---------- Stickers (100 x 100 artwork; the die-cut edge is added when they load) ---------- */
const face = (x, y, s = 1, c = INK.night) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}">
  <ellipse cx="-9" cy="0" rx="2.8" ry="4"/><ellipse cx="9" cy="0" rx="2.8" ry="4"/>
  <circle cx="-8" cy="-1.5" r="1" fill="#fff"/><circle cx="10" cy="-1.5" r="1" fill="#fff"/>
  <path d="M-4 5Q0 10 4 5" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
  <circle cx="-15" cy="6" r="3.4" fill="#ff6f86" opacity=".75"/><circle cx="15" cy="6" r="3.4" fill="#ff6f86" opacity=".75"/></g>`;
const petals = (n, r, rad, c) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2;
  return `<circle cx="${(50 + Math.cos(a) * r).toFixed(1)}" cy="${(50 + Math.sin(a) * r).toFixed(1)}" r="${rad}" fill="${c}"/>`;
}).join('');
const STAR = 'M50 6 62 36 94 38 69 58 78 90 50 72 22 90 31 58 6 38 38 36Z';

const STICKERS = {
  daisy:    ['Daisy', petals(8, 29, 14.5, INK.pink) + `<circle cx="50" cy="50" r="23" fill="${INK.yellow}"/>` + face(50, 48)],
  cherry:   ['Cherries', `<path d="M30 62Q34 28 62 12Q66 36 72 58" fill="none" stroke="${INK.leaf}" stroke-width="5" stroke-linecap="round"/><path d="M62 12Q84 4 94 22Q76 32 62 12Z" fill="${INK.lime}"/><circle cx="28" cy="70" r="22" fill="${INK.tomato}"/><circle cx="73" cy="72" r="22" fill="${INK.crimson}"/>` + face(28, 69, .8) + face(73, 71, .8, INK.cream)],
  cat:      ['Cat', `<path d="M14 14 38 26Q50 23 62 26L86 14Q92 34 90 54Q88 88 50 88Q12 88 10 54Q8 34 14 14Z" fill="${INK.sky}"/><path d="M19 23 32 30 20 40ZM81 23 68 30 80 40Z" fill="${INK.pink}"/><ellipse cx="50" cy="66" rx="19" ry="14" fill="${INK.cream}"/>` + face(50, 55, 1.35) + `<path d="M44 58H56L50 64Z" fill="${INK.tomato}"/>`],
  star:     ['Star', `<path d="${STAR}" fill="${INK.yellow}" stroke="${INK.yellow}" stroke-width="7" stroke-linejoin="round"/>` + face(50, 50, 1.1)],
  heart:    ['Heart', `<path d="M50 90C-14 46 18 4 50 30C82 4 114 46 50 90Z" fill="${INK.tomato}"/><path d="M24 36Q28 28 37 28" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/>`],
  bow:      ['Bow', `<path d="M42 54 26 92 46 82 52 56ZM58 54 74 92 54 82 48 56Z" fill="${INK.crimson}"/><path d="M50 44Q22 12 8 24Q0 44 8 66Q24 74 50 52Q76 74 92 66Q100 44 92 24Q78 12 50 44Z" fill="${INK.berry}"/><g fill="${INK.cream}"><circle cx="20" cy="36" r="4"/><circle cx="24" cy="54" r="4"/><circle cx="80" cy="36" r="4"/><circle cx="76" cy="54" r="4"/><circle cx="34" cy="43" r="3"/><circle cx="66" cy="43" r="3"/></g><rect x="40" y="36" width="20" height="24" rx="8" fill="${INK.crimson}"/>`],
  mushroom: ['Mushroom', `<path d="M34 50H66Q64 66 72 84Q74 92 64 92H36Q26 92 28 84Q36 66 34 50Z" fill="#fff3df"/><path d="M50 8Q92 10 94 48Q94 58 84 58H16Q6 58 6 48Q8 10 50 8Z" fill="${INK.tomato}"/><g fill="${INK.cream}"><circle cx="30" cy="34" r="8"/><circle cx="56" cy="22" r="7"/><circle cx="76" cy="42" r="7"/><circle cx="52" cy="46" r="5"/></g>` + face(50, 71, .85)],
  lemon:    ['Lemon', `<path d="M8 58Q4 50 12 46Q22 20 52 20Q78 20 86 42Q98 46 94 56Q88 60 85 64Q74 86 50 86Q22 86 14 64Z" fill="${INK.yellow}"/><path d="M52 20Q58 2 80 8Q76 26 52 20Z" fill="${INK.leaf}"/>` + face(49, 53, 1.2)],
  phone:    ['Telephone', `<path d="M24 42H76L88 80Q90 90 80 90H20Q10 90 12 80Z" fill="${INK.lime}"/><path d="M6 36Q6 12 50 12Q94 12 94 36Q94 46 84 46H76Q68 46 68 36Q68 32 50 32Q32 32 32 36Q32 46 24 46H16Q6 46 6 36Z" fill="${INK.leaf}"/><circle cx="50" cy="64" r="19" fill="${INK.cream}"/>` + face(50, 62, .95)],
  butterfly:['Butterfly', `<path d="M48 48Q18 6 8 22Q2 50 30 54Q10 66 22 84Q40 88 50 58Q60 88 78 84Q90 66 70 54Q98 50 92 22Q82 6 52 48Z" fill="${INK.orange}"/><g fill="${INK.yellow}"><circle cx="22" cy="34" r="8"/><circle cx="78" cy="34" r="8"/><circle cx="32" cy="72" r="6"/><circle cx="68" cy="72" r="6"/></g><path d="M50 36V78M50 38 40 18M50 38 60 18" stroke="${INK.night}" stroke-width="6" stroke-linecap="round" fill="none"/>`],
  camera:   ['Camera', `<path d="M32 26 38 14H62L68 26Z" fill="${INK.crimson}"/><rect x="6" y="24" width="88" height="62" rx="12" fill="${INK.pink}"/><rect x="6" y="42" width="88" height="10" fill="${INK.cream}"/><circle cx="50" cy="56" r="23" fill="${INK.cream}"/><circle cx="50" cy="56" r="17" fill="${INK.blue}"/><circle cx="50" cy="56" r="8" fill="${INK.yellow}"/><circle cx="57" cy="49" r="4" fill="#fff"/><circle cx="82" cy="33" r="4" fill="${INK.yellow}"/>`],
  lips:     ['Lips', `<path d="M4 48Q24 20 38 24Q46 25 50 32Q54 25 62 24Q76 20 96 48Q76 82 50 82Q24 82 4 48Z" fill="${INK.crimson}"/><path d="M14 48Q32 42 50 46Q68 42 86 48Q68 60 50 58Q32 60 14 48Z" fill="#fff"/><path d="M32 70Q40 74 50 74" stroke="${INK.pink}" stroke-width="5" stroke-linecap="round" fill="none"/>`],
  icecream: ['Ice cream', `<path d="M26 52H74L54 94Q50 98 46 94Z" fill="${INK.orange}"/><path d="M34 54 60 82M50 54 65 71M66 54 40 82M50 54 35 71" stroke="${INK.cream}" stroke-width="2.5"/><path d="M50 6Q80 8 80 40Q88 52 74 56Q66 64 58 56Q50 66 42 56Q34 64 26 56Q12 52 20 40Q20 8 50 6Z" fill="${INK.pink}"/>` + face(50, 36, 1.05) + `<circle cx="50" cy="8" r="7" fill="${INK.tomato}"/>`],
  apple:    ['Rainbow', `<path d="M4 76A46 46 0 0 1 96 76H78A28 28 0 0 0 22 76Z" fill="${INK.tomato}"/><path d="M15 76A35 35 0 0 1 85 76H76A26 26 0 0 0 24 76Z" fill="${INK.yellow}"/><path d="M24 76A26 26 0 0 1 76 76H66A16 16 0 0 0 34 76Z" fill="${INK.sky}"/><g fill="#fff"><circle cx="14" cy="76" r="11"/><circle cx="27" cy="72" r="11"/><circle cx="36" cy="80" r="8"/><circle cx="86" cy="76" r="11"/><circle cx="73" cy="72" r="11"/><circle cx="64" cy="80" r="8"/><rect x="8" y="74" width="30" height="13" rx="6"/><rect x="62" y="74" width="30" height="13" rx="6"/></g>`]
};
STICKERS.rainbow = STICKERS.apple; delete STICKERS.apple;

const WORDS = {
  cute:    ['cute!', INK.tomato, INK.cream, INK.blue],
  wow:     ['wow!', INK.yellow, INK.crimson, INK.cream],
  xoxo:    ['xoxo', INK.berry, INK.cream, INK.leaf],
  besties: ['besties', INK.sky, INK.cream, INK.crimson],
  again:   ['one more!', INK.lime, INK.night, INK.cream],
  icons:   ['icons only', INK.orange, INK.cream, INK.blue]
};

const sprites = {};   // id -> canvas with the die-cut edge baked in
const svgURL = inner => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 100 100">${inner}</svg>`);
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });

function dieCut(img) {
  const S = 480, pad = 52, art = S - pad * 2;
  const tint = color => {
    const c = makeCanvas(S, S), x = c.getContext('2d');
    x.drawImage(img, pad, pad, art, art);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, S, S);
    return c;
  };
  const out = makeCanvas(S, S), ctx = out.getContext('2d');
  [[INK.blue, 36], [INK.cream, 21]].forEach(([color, r]) => {
    const t = tint(color);
    for (let a = 0; a < 48; a++) ctx.drawImage(t, Math.cos(a / 48 * 6.2832) * r, Math.sin(a / 48 * 6.2832) * r);
    ctx.drawImage(t, 0, 0);
  });
  ctx.drawImage(img, pad, pad, art, art);
  return out;
}

function wordSprite([text, fill, inner, outer]) {
  const font = '150px Shrikhand', m = makeCanvas(1, 1).getContext('2d');
  m.font = font;
  const c = makeCanvas(m.measureText(text).width + 90, 250), ctx = c.getContext('2d');
  ctx.font = font; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  [[outer, 62], [inner, 34]].forEach(([color, w]) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.strokeText(text, c.width / 2, 128); });
  ctx.fillStyle = fill; ctx.fillText(text, c.width / 2, 128);
  return c;
}

async function loadSprites() {
  await Promise.all([document.fonts.load('40px Shrikhand'), document.fonts.load('40px Smokum'), document.fonts.load('700 20px Kodchasan')]).catch(() => {});
  await Promise.all(Object.entries(STICKERS).map(async ([id, [, art]]) => {
    const img = new Image();
    img.src = svgURL(art);
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
    sprites[id] = dieCut(img);
  }));
  for (const id in WORDS) sprites[id] = wordSprite(WORDS[id]);
}
const stickerName = id => STICKERS[id] ? STICKERS[id][0] : WORDS[id][0];

/* ---------- Papers: strip backgrounds. ink = [logo fill, inner edge, outer edge] ---------- */
const flat = color => (ctx, w, h) => { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); };
const gingham = (base, tint, size) => (ctx, w, h) => {
  flat(base)(ctx, w, h);
  ctx.fillStyle = tint; ctx.globalAlpha = .5;
  for (let x = 0; x < w; x += size * 2) ctx.fillRect(x, 0, size, h);
  for (let y = 0; y < h; y += size * 2) ctx.fillRect(0, y, w, size);
  ctx.globalAlpha = 1;
};
const dots = (base, color, gap, r) => (ctx, w, h) => {
  flat(base)(ctx, w, h); ctx.fillStyle = color; ctx.beginPath();
  for (let j = 0, y = 0; y < h + gap; y += gap / 2, j++)
    for (let x = j % 2 ? gap / 2 : 0; x < w + gap; x += gap) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }
  ctx.fill();
};
const PAPERS = {
  picnic:  ['Picnic blue', gingham('#fff', INK.sky, 40), [INK.berry, INK.cream, INK.blue]],
  diner:   ['Diner red', gingham('#fff', '#e0263c', 40), [INK.sky, INK.cream, INK.crimson]],
  playroom:['Playroom', (ctx, w, h) => {
    flat(INK.paper)(ctx, w, h);
    const c = [INK.crimson, INK.blue, INK.lime, INK.yellow];
    let i = 0;
    for (let y = 60; y < h + 200; y += 235) for (let x = (Math.round(y / 235) % 2) * 170; x < w + 150; x += 340) {
      ctx.fillStyle = c[i++ % 4]; ctx.beginPath(); ctx.arc(x, y, 100, 0, 7); ctx.fill();
    }
  }, [INK.tomato, INK.cream, INK.blue]],
  ladybug: ['Ladybug', dots('#fff', '#e0263c', 52, 9), [INK.pale, INK.cream, '#e0263c']],
  berry:   ['Berry', dots(INK.crimson, INK.pink, 90, 11), [INK.yellow, INK.crimson, INK.cream]],
  limeade: ['Limeade', dots(INK.lime, INK.cream, 90, 14), [INK.tomato, INK.cream, INK.leaf]],
  graph:   ['Homework', (ctx, w, h) => {
    flat('#e9eef4')(ctx, w, h); ctx.strokeStyle = '#a9cdea'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 20; x < w; x += 28) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = 20; y < h; y += 28) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  }, [INK.sky, INK.cream, INK.tomato]],
  deck:    ['Deck chair', (ctx, w, h) => {
    const c = [INK.tomato, INK.cream, INK.orange, INK.cream, INK.yellow, INK.cream];
    for (let i = 0, x = 0; x < w; x += 40, i++) { ctx.fillStyle = c[i % 6]; ctx.fillRect(x, 0, 41, h); }
  }, [INK.crimson, INK.cream, INK.blue]],
  butter:  ['Butter', flat(INK.yellow), [INK.tomato, INK.cream, INK.blue]],
  cream:   ['Cream', flat(INK.cream), [INK.berry, '#fff', INK.blue]],
  night:   ['Late show', dots(INK.night, INK.yellow, 130, 6), [INK.pink, INK.night, INK.pale]]
};

/* ---------- Frames: the edge shape of each photo ---------- */
function bumps(p, x, y, w, h, size, inward) {
  const nx = Math.max(4, Math.round(w / size)), ny = Math.max(4, Math.round(h / size)), sx = w / nx, sy = h / ny;
  p.moveTo(x, y);
  for (let i = 0; i < nx; i++) p.arc(x + sx * (i + .5), y, sx / 2, Math.PI, 0, inward);
  for (let i = 0; i < ny; i++) p.arc(x + w, y + sy * (i + .5), sy / 2, -Math.PI / 2, Math.PI / 2, inward);
  for (let i = nx; i--;) p.arc(x + sx * (i + .5), y + h, sx / 2, 0, Math.PI, inward);
  for (let i = ny; i--;) p.arc(x, y + sy * (i + .5), sy / 2, Math.PI / 2, -Math.PI / 2, inward);
  p.closePath();
}
const FRAMES = {
  soft:    ['Soft', (p, x, y, w, h) => p.roundRect(x, y, w, h, 34)],
  square:  ['Square', (p, x, y, w, h) => p.rect(x, y, w, h)],
  arch:    ['Arch', (p, x, y, w, h) => { const r = Math.min(w / 2, h * .62); p.roundRect(x, y, w, h, [r, r, 22, 22]); }],
  oval:    ['Oval', (p, x, y, w, h) => p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7)],
  cloud:   ['Cloud', (p, x, y, w, h) => { const i = 32; bumps(p, x + i, y + i, w - i * 2, h - i * 2, 56, false); }],
  stamp:   ['Stamp', (p, x, y, w, h) => bumps(p, x, y, w, h, 40, true)]
};
