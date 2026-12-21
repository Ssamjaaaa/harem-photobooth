/* HAREM app: rooms, capturing, decorating and saving. */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  shots: [],            // shots[i] = { id, canvas } or null, one per slot
  retake: null,         // slot being retaken
  mirror: true, running: null, view: 'home', selected: null, shotId: 0
};
let design = { layout: 'classic', paper: 'picnic', frame: 'soft', filter: 'none', stickers: [], caption: '', date: true };
const history = [];

const slots = () => LAYOUTS[design.layout].slots;
const count = () => slots().length;
const hasShots = () => state.shots.some(Boolean);
const nextSlot = () => {
  if (state.retake !== null && state.retake < count()) return state.retake;
  for (let i = 0; i < count(); i++) if (!state.shots[i]) return i;
  return -1;
};
const say = text => { $('#live-region').textContent = text; };
let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
}

/* ---------- Rooms ---------- */
let moving = false;
async function go(view, { curtain = true, push = true } = {}) {
  if (!document.getElementById('view-' + view)) view = 'home';
  if ((view === 'decorate' || view === 'print') && !hasShots()) {
    toast('Take or add a photo first'); view = 'booth';
  }
  if (moving || view === state.view) return;
  moving = true;
  if (view !== 'booth' || hasShots()) $('#toast').classList.remove('on');
  stopRun();
  const drapes = $('#drapes'), animate = curtain && !calm.matches;
  if (animate) { drapes.classList.add('show'); await wait(20); drapes.classList.add('shut'); await wait(450); }
  if (state.view === 'booth') Camera.stop();
  state.view = document.body.dataset.view = view;
  if (push) window.history.pushState(null, '', '#' + view);
  scrollTo(0, 0);
  $$('.steps button').forEach(b => b.dataset.go === view ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  if (view === 'booth') { refresh(); openCamera(); }
  if (view === 'decorate') { refresh(); }
  if (view === 'print') printStrip();
  if (animate) { drapes.classList.remove('shut'); await wait(430); drapes.classList.remove('show'); }
  moving = false;
}
addEventListener('popstate', () => go(location.hash.slice(1) || 'home', { push: false }));

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('close' in b.dataset) b.closest('dialog').close();
  if (b.dataset.open === 'upload') $('#file').click();
  else if (b.dataset.open) document.getElementById(b.dataset.open).showModal();
  if (b.dataset.go) go(b.dataset.go);
});
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

/* ---------- Camera and live preview ---------- */
function notice(err) {
  const [title, text] = Camera.explain(err);
  $('#noticeTitle').textContent = title; $('#noticeText').textContent = text;
  $('#notice').hidden = false;
  $('#retryCam').hidden = !!window.claude;
  updateBooth();
}
async function openCamera(action = () => Camera.open()) {
  $('#notice').hidden = true;
  try {
    if (await action()) { $('#switchCam').hidden = Camera.devices.length < 2; updateBooth(); requestAnimationFrame(paintLive); }
  } catch (err) { if (state.view === 'booth') notice(err); }
}
Camera.video = $('#video');
Camera.onlost = () => { stopRun(); notice({ name: 'Lost' }); };
$('#retryCam').onclick = () => openCamera();
$('#switchCam').onclick = () => { stopRun(); openCamera(() => Camera.next()); };

let painting = 0;
function paintLive() {
  const id = ++painting, c = $('#live'), ctx = c.getContext('2d', { willReadFrequently: true });
  const frame = () => {
    if (id !== painting || state.view !== 'booth' || !Camera.stream) return;
    if (Camera.ready) {
      const [, , w, h] = slots()[Math.max(0, nextSlot())], cw = w >= h ? 560 : Math.round(560 * w / h), ch = Math.round(cw * h / w);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      ctx.save();
      if (state.mirror) { ctx.translate(cw, 0); ctx.scale(-1, 1); }
      drawCover(ctx, Camera.video, 0, 0, cw, ch);
      ctx.restore();
      applyFilter(ctx, cw, ch, design.filter);
    }
    requestAnimationFrame(frame);
  };
  frame();
}

function updateBooth() {
  const next = nextSlot(), [, , w, h] = slots()[Math.max(0, next)], left = slots().filter((_, i) => !state.shots[i]).length;
  $('#stage').style.setProperty('--ar', w / h);
  const live = !!Camera.stream, one = mode() === 'one' || state.retake !== null;
  $('#shutter').disabled = !live && !state.running;
  $('#shutter').classList.toggle('running', !!state.running);
  $('#shutterText').textContent = state.running ? 'Stop' : next < 0 ? 'Retake all' : one ? `Take photo ${next + 1}` : left === 1 ? 'Take 1 photo' : `Take ${left} photos`;
  $('#shotno').textContent = live && next >= 0 ? `${next + 1} of ${count()}` : '';
  $('#toDecorate').disabled = !hasShots();
}
const mode = () => $('[name=mode]:checked').value;
$$('[name=mode]').forEach(r => r.onchange = updateBooth);

/* ---------- Taking photos ---------- */
function stopRun() { if (state.running) { state.running.stop = true; state.running = null; $('#count').textContent = ''; updateBooth(); } }

async function countdown(run) {
  const el = $('#count');
  for (let n = +$('[name=timer]:checked').value; n > 0; n--) {
    el.textContent = n; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    say(String(n)); Sound.tick();
    await wait(1000);
    if (run.stop) return false;
  }
  el.textContent = '';
  return true;
}

function keepShot(canvas, slot) {
  state.shots[slot] = { id: ++state.shotId, canvas };
  if (state.retake === slot) state.retake = null;
}

async function shoot() {
  if (state.running) return stopRun();
  if (!Camera.ready) return;
  if (nextSlot() < 0) state.shots = [];
  const single = mode() === 'one' || state.retake !== null, run = state.running = { stop: false };
  updateBooth();
  do {
    const slot = nextSlot();
    if (!(await countdown(run)) || !Camera.ready) return;
    const shot = Camera.grab(state.mirror);
    const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    Sound.snap();
    keepShot(shot, slot);
    say(`Photo ${slot + 1} taken`);
    refresh();
    if (single || nextSlot() < 0) break;
    await wait(900);
    if (run.stop) return;
  } while (true);
  state.running = null;
  updateBooth();
  if (nextSlot() < 0) toast('That’s the set! Dress it up when you’re ready.');
}
$('#shutter').onclick = shoot;
addEventListener('keydown', e => {
  if (e.code === 'Space' && state.view === 'booth' && !e.repeat && !$('dialog[open]') && !e.target.closest('button,input')) { e.preventDefault(); shoot(); }
});
$('#mirror').onclick = e => { state.mirror = !state.mirror; e.currentTarget.setAttribute('aria-pressed', state.mirror); };
$('#sound').onclick = e => { Sound.on = !Sound.on; e.currentTarget.setAttribute('aria-pressed', Sound.on); };

/* ---------- Adding photos from files ---------- */
$('#file').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  stopRun();
  let added = 0, failed = 0;
  for (const f of files) {
    const slot = nextSlot();
    if (slot < 0) break;
    try { keepShot(await photoFromFile(f), slot); added++; } catch { failed++; }
  }
  const spare = files.length - added - failed;
  if (failed) toast(`${failed === 1 ? 'One file' : failed + ' files'} couldn’t be opened. Use JPG, PNG or WebP photos.`);
  else if (!added) toast('Every spot is full. Remove a photo first.');
  else if (spare) toast(`Added ${added}. This layout has no room for the other ${spare}.`);
  else toast(added === 1 ? 'Photo added' : `${added} photos added`);
  if (state.view === 'home') go('booth'); else refresh();
};

/* ---------- Shared lists: layouts, filters, photo tray ---------- */
function change(patch) {
  history.push(JSON.stringify(design)); if (history.length > 60) history.shift();
  Object.assign(design, patch);
  refresh();
}
function press(btns, on) { btns.forEach(b => b.setAttribute('aria-pressed', on(b))); }

$$('[data-layouts]').forEach(box => {
  box.innerHTML = Object.entries(LAYOUTS).map(([id, l]) => `<button type="button" data-layout="${id}">${layoutIcon(id)}${l.name}</button>`).join('');
  box.onclick = e => {
    const b = e.target.closest('[data-layout]');
    if (!b || b.dataset.layout === design.layout) return;
    stopRun(); state.retake = null; change({ layout: b.dataset.layout });
  };
});

function samplePhoto() {   // shown in filter thumbnails until there is a real photo
  const c = makeCanvas(200, 160), x = c.getContext('2d');
  PAPERS.playroom[1](x, 200, 160);
  x.drawImage(sprites.cat, 0, 14, 130, 130); x.drawImage(sprites.daisy, 84, 34, 120, 120);
  return { id: 0, canvas: c };
}
let sample;
$$('[data-filters]').forEach(box => {
  box.innerHTML = Object.entries(FILTERS).map(([id, f]) => `<button type="button" class="opt" data-filter="${id}"><canvas width="152" height="114"></canvas>${f.name}</button>`).join('');
  box.onclick = e => { const b = e.target.closest('[data-filter]'); if (b && b.dataset.filter !== design.filter) change({ filter: b.dataset.filter }); };
});
let thumbsFor = null;
function paintFilterThumbs() {
  const shot = state.shots.find(Boolean) || sample;
  if (!shot || thumbsFor === shot.id) return;
  thumbsFor = shot.id;
  $$('[data-filter]').forEach(b => b.firstChild.getContext('2d').drawImage(filteredPhoto(shot, 152, 114, b.dataset.filter), 0, 0));
}

function paintTrays() {
  const next = nextSlot();
  $$('[data-tray]').forEach(tray => {
    tray.style.setProperty('--cols', count() > 4 ? '1fr 1fr' : '1fr');
    tray.style.setProperty('--n', count() > 4 ? 3 : count());
    tray.replaceChildren(...slots().map(([, , w, h], i) => {
      const cell = document.createElement('div'), shot = state.shots[i];
      cell.className = 'cell' + (shot ? ' full' : '') + (i === next ? ' next' : '');
      cell.style.setProperty('--ar', w / h);
      if (!shot) { cell.textContent = i + 1; return cell; }
      const c = makeCanvas(w / 2, h / 2), bar = document.createElement('div');
      c.getContext('2d').drawImage(filteredPhoto(shot, w, h, design.filter), 0, 0, c.width, c.height);
      [['Retake', () => { stopRun(); state.retake = i; state.view === 'booth' ? refresh() : go('booth'); }],
       ['Remove', () => { stopRun(); state.shots[i] = null; if (!hasShots() && state.view === 'decorate') go('booth'); else refresh(); }]
      ].forEach(([label, fn]) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: count() > 4 && state.view === 'booth' ? { Retake: '↻', Remove: '×' }[label] : label, title: label, onclick: fn });
        b.setAttribute('aria-label', `${label} photo ${i + 1}`); bar.append(b);
      });
      cell.append(c, bar);
      return cell;
    }));
  });
}

/* ---------- Decorating ---------- */
const strip = $('#strip'), sctx = strip.getContext('2d'), base = makeCanvas(1, 1);
function paintBase() {
  const l = LAYOUTS[design.layout];
  base.width = strip.width = l.w; base.height = strip.height = l.h;
  $('#preview').style.setProperty('--ar', l.w / l.h);
  drawBase(base.getContext('2d'), design, state.shots);
}
function paintStickers() {
  const l = LAYOUTS[design.layout];
  sctx.drawImage(base, 0, 0);
  design.stickers.forEach(s => drawSticker(sctx, s, l));
  const s = design.stickers[state.selected], g = $('#grip');
  g.hidden = !s;
  if (!s) return;
  const [w, h] = stickerBox(s);
  Object.assign(g.style, {
    width: w / l.w * 100 + '%', height: h / l.h * 100 + '%',
    left: (s.x - w / l.w / 2) * 100 + '%', top: (s.y - h / l.h / 2) * 100 + '%', transform: `rotate(${s.rot}rad)`
  });
}

$('#stickerList').innerHTML = [...Object.keys(STICKERS), ...Object.keys(WORDS)].map(id => `<button type="button" class="${WORDS[id] ? 'word' : ''}" data-add="${id}" aria-label="Add ${stickerName(id)} sticker"></button>`).join('');
let spot = 0;
$('#stickerList').onclick = e => {
  const id = e.target.closest('[data-add]')?.dataset.add;
  if (!id) return;
  const l = LAYOUTS[design.layout], places = [[.8, .17], [.2, .3], [.8, .5], [.2, .7], [.75, .82], [.5, .4], [.25, .16], [.8, .3]], [x, y] = places[spot++ % places.length];
  state.selected = design.stickers.length;
  change({ stickers: [...design.stickers, { id, x, y, size: Math.min(l.w, l.h) * .27, rot: (Math.random() - .5) * .5 }] });
};
$('#clearStickers').onclick = () => { if (design.stickers.length) { state.selected = null; change({ stickers: [] }); } };
function removeSelected() {
  const i = state.selected; state.selected = null;
  change({ stickers: design.stickers.filter((_, n) => n !== i) });
}
$('#gripDel').onclick = removeSelected;

/* Dragging edits a copy of the sticker list, saved to history once on the first movement. */
function drag(e, onMove) {
  const before = JSON.stringify(design); let moved = false;
  const target = e.currentTarget; target.setPointerCapture(e.pointerId);
  const move = ev => {
    if (!moved) { moved = true; history.push(before); }
    onMove(point(ev), design.stickers[state.selected]); paintStickers();
  };
  const end = () => { target.removeEventListener('pointermove', move); $('#undo').disabled = !history.length; };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', end, { once: true }); target.addEventListener('pointercancel', end, { once: true });
}
const point = e => { const r = strip.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * strip.width, (e.clientY - r.top) / r.height * strip.height]; };

strip.addEventListener('pointerdown', e => {
  const [px, py] = point(e), slack = 14 * strip.width / strip.clientWidth;
  let hit = -1;
  design.stickers.forEach((s, i) => {
    const dx = px - s.x * strip.width, dy = py - s.y * strip.height, [w, h] = stickerBox(s), c = Math.cos(s.rot), n = Math.sin(s.rot);
    if (Math.abs(dx * c + dy * n) < Math.max(w / 2, slack) && Math.abs(dy * c - dx * n) < Math.max(h / 2, slack)) hit = i;
  });
  if (hit < 0) { state.selected = null; return paintStickers(); }
  e.preventDefault();
  design.stickers.push(...design.stickers.splice(hit, 1));       // bring to front
  state.selected = design.stickers.length - 1; paintStickers();
  const s = design.stickers[state.selected], ox = px - s.x * strip.width, oy = py - s.y * strip.height;
  $('#grip').focus({ preventScroll: true });
  drag(e, ([x, y], t) => { t.x = Math.min(1, Math.max(0, (x - ox) / strip.width)); t.y = Math.min(1, Math.max(0, (y - oy) / strip.height)); });
});
$('#gripTurn').addEventListener('pointerdown', e => {
  e.preventDefault();
  const s = design.stickers[state.selected], cx = s.x * strip.width, cy = s.y * strip.height, [px, py] = point(e);
  const d0 = Math.hypot(px - cx, py - cy), a0 = Math.atan2(py - cy, px - cx), size = s.size, rot = s.rot;
  drag(e, ([x, y], t) => {
    t.size = Math.min(1100, Math.max(60, size * Math.hypot(x - cx, y - cy) / d0));
    t.rot = rot + Math.atan2(y - cy, x - cx) - a0;
  });
});
$('#grip').addEventListener('keydown', e => {
  if (e.target.id !== 'grip') return;
  const step = e.shiftKey ? .05 : .01;
  const act = {
    ArrowLeft: s => s.x -= step, ArrowRight: s => s.x += step, ArrowUp: s => s.y -= step, ArrowDown: s => s.y += step,
    '+': s => s.size *= 1.08, '=': s => s.size *= 1.08, '-': s => s.size /= 1.08, '[': s => s.rot -= .1, ']': s => s.rot += .1
  }[e.key];
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return removeSelected(); }
  if (!act) return;
  e.preventDefault();
  history.push(JSON.stringify(design));
  const s = design.stickers[state.selected]; act(s);
  s.x = Math.min(1, Math.max(0, s.x)); s.y = Math.min(1, Math.max(0, s.y)); s.size = Math.min(1100, Math.max(60, s.size));
  paintStickers(); $('#undo').disabled = false;
});

$('#undo').onclick = () => { if (!history.length) return; design = JSON.parse(history.pop()); state.selected = null; $('#caption').value = design.caption; $('#date').checked = design.date; refresh(); };

function options(box, items, key, paint) {
  $(box).innerHTML = Object.entries(items).map(([id, [name]]) => `<button type="button" class="opt" data-${key}="${id}"><canvas width="200" height="150"></canvas>${name}</button>`).join('');
  $$(`${box} canvas`).forEach(c => { const ctx = c.getContext('2d'); paint(ctx, c.parentNode.dataset[key]); });
  $(box).onclick = e => { const b = e.target.closest('.opt'); if (b && b.dataset[key] !== design[key]) change({ [key]: b.dataset[key] }); };
}
options('#paperList', PAPERS, 'paper', (ctx, id) => { ctx.scale(.6, .6); PAPERS[id][1](ctx, 334, 250); });
options('#frameList', FRAMES, 'frame', (ctx, id) => {
  const p = new Path2D(); ctx.scale(.5, .5); FRAMES[id][1](p, 24, 24, 352, 252);
  ctx.lineWidth = 28; ctx.strokeStyle = INK.blue; ctx.lineJoin = 'round'; ctx.stroke(p); ctx.lineWidth = 14; ctx.strokeStyle = INK.cream; ctx.stroke(p); ctx.fillStyle = INK.pink; ctx.fill(p);
});

const tabs = $$('[role=tab]');
function openTab(t) {
  tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
}
tabs.forEach((t, i) => {
  t.onclick = () => openTab(t);
  t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; openTab(n); n.focus(); } };
});
openTab(tabs[0]);

$('#caption').onfocus = () => { $('#caption').dataset.before = JSON.stringify(design); };
$('#caption').oninput = e => { design.caption = e.target.value; paintBase(); paintStickers(); };
$('#caption').onchange = e => { const b = e.target.dataset.before; if (b) { history.push(b); e.target.dataset.before = JSON.stringify(design); $('#undo').disabled = false; } };
$('#date').onchange = e => change({ date: e.target.checked });

/* ---------- Printing and saving ---------- */
let finished = null;
const fileName = () => `HAREM-${design.layout}-${dateLabel().replaceAll('.', '-')}.png`;
async function printStrip() {
  state.selected = null;
  finished = null;
  const out = renderStrip(design, state.shots), c = $('#final');
  c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0);
  c.classList.remove('out'); void c.offsetWidth; c.classList.add('out');
  if (!calm.matches) for (let i = 0; i < 6; i++) setTimeout(() => state.view === 'print' && Sound.tone(150 + i % 2 * 40, .16, 'sawtooth', .025), 350 + i * 340);
  finished = await new Promise(r => out.toBlob(r, 'image/png'));
  const file = new File([finished], fileName(), { type: 'image/png' });
  $('#share').hidden = !navigator.canShare?.({ files: [file] }) || !!window.claude;
}
$('#download').onclick = async () => {
  if (!finished) return toast('Still printing. Try again in a second.');
  const host = window.claude?.use && await window.claude.use('downloads');
  if (host) {
    try { await host.save({ filename: fileName(), data: finished }); toast('Strip saved'); } catch { toast('The strip wasn’t saved. Press Download strip to try again.'); }
    return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(finished), download: fileName() });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Strip downloaded');
};
$('#share').onclick = () => navigator.share({ files: [new File([finished], fileName(), { type: 'image/png' })], title: 'My HAREM strip' }).catch(() => {});
$('#again').onclick = () => {
  state.shots = []; state.retake = null; state.selected = null; history.length = 0; photoCache.clear();
  design = { ...design, stickers: [], caption: '' }; $('#caption').value = '';
  go('booth');
};

/* ---------- Keep every control in step with the state ---------- */
function refresh() {
  press($$('[data-layout]'), b => b.dataset.layout === design.layout);
  press($$('[data-filter]'), b => b.dataset.filter === design.filter);
  press($$('[data-paper]'), b => b.dataset.paper === design.paper);
  press($$('[data-frame]'), b => b.dataset.frame === design.frame);
  $('#undo').disabled = !history.length;
  paintTrays(); paintFilterThumbs(); updateBooth();
  if (state.view === 'decorate') { paintBase(); paintStickers(); }
}

/* ---------- Start ---------- */
$$('[data-logo]').forEach(el => { el.innerHTML = logoSVG(); });
$$('[data-art]').forEach(g => { g.innerHTML = STICKERS[g.dataset.art][1]; });
$('[data-minis]').innerHTML = ['classic', 'grid', 'postcard'].map(layoutIcon).join('');
$$('[data-beads]').forEach(p => { p.innerHTML = [...p.dataset.beads].map(ch => /[* ]/.test(ch) ? '<i class="gap"></i>' : `<i>${ch}</i>`).join(''); });
loadSprites().then(() => {
  $$('[data-sticker]').forEach(c => c.getContext('2d').drawImage(sprites[c.dataset.sticker], 0, 0, c.width, c.height));
  $$('[data-add]').forEach(b => { const s = sprites[b.dataset.add], k = (WORDS[b.dataset.add] ? 220 : 156) / Math.max(s.width, s.height), c = makeCanvas(s.width * k, s.height * k); c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); c.style.width = c.width / 2 + 'px'; b.append(c); });
  sample = samplePhoto();
  refresh();
  if (location.hash.length > 1) go(location.hash.slice(1), { curtain: false, push: false });
});
}
