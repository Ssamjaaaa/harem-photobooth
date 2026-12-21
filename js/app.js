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
async function go(view, { curtain = true, push = true, follow = false } = {}) {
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
  if (state.view === 'booth') { Camera.stop(); Duo.cameraChanged(); }
  if (!follow && view !== 'home') Duo.send({ t: 'view', view });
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
    if (await action()) { Duo.cameraChanged(); $('#switchCam').hidden = Camera.devices.length < 2; updateBooth(); requestAnimationFrame(paintLive); }
  } catch (err) { if (state.view === 'booth') notice(err); }
}
Camera.video = $('#video');
Camera.onlost = () => { stopRun(); Duo.cameraChanged(); notice({ name: 'Lost' }); };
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
      const person = (video, mirror, x, w) => {
        ctx.save(); ctx.translate(mirror ? x + w : x, 0); if (mirror) ctx.scale(-1, 1);
        drawCover(ctx, video, 0, 0, w, ch); ctx.restore();
      };
      if (Duo.on) {
        const half = cw / 2, fx = Duo.side ? 0 : half;
        person(Camera.video, state.mirror, half - fx, half);
        if (Duo.ready) person(Duo.video, Duo.friendMirror, fx, half);
        else {
          ctx.fillStyle = INK.pale; ctx.fillRect(fx, 0, half, ch);
          const s = Math.min(half, ch) * .6; if (sprites.lemon) ctx.drawImage(sprites.lemon, fx + (half - s) / 2, (ch - s) / 2, s, s);
        }
        drawSeam(ctx, 0, 0, cw, ch);
      } else person(Camera.video, state.mirror, 0, cw);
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
  $('#shutter').disabled = (!live || (Duo.on && !Duo.ready)) && !state.running;
  $('#shutter').classList.toggle('running', !!state.running);
  $('#shutterText').textContent = state.running ? 'Stop' : Duo.on && live && !Duo.ready ? 'Waiting for your friend’s camera' : next < 0 ? 'Retake all' : one ? `Take photo ${next + 1}` : left === 1 ? 'Take 1 photo' : `Take ${left} photos`;
  $('#shotno').textContent = live && next >= 0 ? `${next + 1} of ${count()}` : '';
  $('#toDecorate').disabled = !hasShots();
}
const mode = () => $('[name=mode]:checked').value;
$$('[name=mode]').forEach(r => r.onchange = updateBooth);

/* ---------- Taking photos ---------- */
function stopRun(tell = true) { if (state.running) { if (tell) Duo.send({ t: 'stop' }); state.running.stop = true; state.running = null; $('#count').textContent = ''; updateBooth(); } }

function showCount(n) {
  const el = $('#count');
  el.textContent = n; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  say(String(n)); Sound.tick();
}
async function countdown(run, slot) {
  for (let n = +$('[name=timer]:checked').value; n > 0; n--) {
    showCount(n); Duo.send({ t: 'count', n, slot });
    await wait(1000);
    if (run.stop) return false;
  }
  $('#count').textContent = '';
  return true;
}

const newId = () => `${++state.shotId}-${Math.random().toString(36).slice(2, 8)}`;
function keepShot(picture, slot, id = newId()) {   // picture: { canvas } or, with a friend, { parts: [left, right] }
  state.shots[slot] = { id, base: id, ...picture };
  if (state.retake === slot) state.retake = null;
}

function takeShot(slot, id) {
  const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  $('#count').textContent = '';
  Sound.snap();
  const mine = Camera.grab(state.mirror);
  if (Duo.on) {
    // Use the friend's live picture for now; their full-quality photo replaces it a moment later.
    const parts = [mine, mine];
    parts[1 - Duo.side] = Duo.ready ? grabFrame(Duo.video, Duo.friendMirror) : mine;
    keepShot({ parts }, slot, id);
    sendPicture({ t: 'frame', slot, id }, mine);
  } else keepShot({ canvas: mine }, slot, id);
  say(`Photo ${slot + 1} taken`);
  refresh();
}

async function shoot() {
  if (state.running) return stopRun();
  if (!Camera.ready || (Duo.on && !Duo.ready)) return;
  if (nextSlot() < 0) { state.shots = []; Duo.send({ t: 'clear' }); }
  const single = mode() === 'one' || state.retake !== null, run = state.running = { stop: false };
  updateBooth();
  do {
    const slot = nextSlot();
    if (!(await countdown(run, slot)) || !Camera.ready) return;
    const id = newId();
    Duo.send({ t: 'snap', slot, id });
    takeShot(slot, id);
    if (single || nextSlot() < 0) break;
    await wait(900);
    if (run.stop) return;
  } while (true);
  state.running = null;
  Duo.send({ t: 'end' });
  updateBooth();
  if (nextSlot() < 0) toast('That’s the set! Dress it up when you’re ready.');
}
$('#shutter').onclick = shoot;
addEventListener('keydown', e => {
  if (e.code === 'Space' && state.view === 'booth' && !e.repeat && !$('dialog[open]') && !e.target.closest('button,input')) { e.preventDefault(); shoot(); }
});
$('#mirror').onclick = e => { state.mirror = Duo.mirror = !state.mirror; Duo.cameraChanged(false); e.currentTarget.setAttribute('aria-pressed', state.mirror); };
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
    try { keepShot({ canvas: await photoFromFile(f) }, slot); sendShot(slot); added++; } catch { failed++; }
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
  Duo.send({ t: 'design', patch });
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
       ['Remove', () => { stopRun(); state.shots[i] = null; Duo.send({ t: 'remove', slot: i }); if (!hasShots() && state.view === 'decorate') go('booth'); else refresh(); }]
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
  change({ stickers: [...design.stickers, { k: newId(), id, x, y, size: Math.min(l.w, l.h) * .27, rot: (Math.random() - .5) * .5 }] });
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
    const s = design.stickers[state.selected];
    if (!s) return;
    onMove(point(ev), s); paintStickers(); shareSticker(s);
  };
  const end = () => {
    if (moved && design.stickers[state.selected]) shareSticker(design.stickers[state.selected], true); target.removeEventListener('pointermove', move); $('#undo').disabled = !history.length; };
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
  paintStickers(); shareSticker(s, true); $('#undo').disabled = false;
});

$('#undo').onclick = () => { if (!history.length) return; design = JSON.parse(history.pop()); state.selected = null; Duo.send({ t: 'design', patch: design }); syncFields(); refresh(); };
function syncFields() { if ($('#caption').value !== design.caption) $('#caption').value = design.caption; $('#date').checked = design.date; }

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
$('#caption').oninput = e => { design.caption = e.target.value; Duo.send({ t: 'design', patch: { caption: design.caption } }); paintBase(); paintStickers(); };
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
function reset() {
  state.shots = []; state.retake = null; state.selected = null; history.length = 0; photoCache.clear();
  design = { ...design, stickers: [], caption: '' }; $('#caption').value = '';
}
$('#again').onclick = () => { Duo.send({ t: 'reset' }); reset(); go('booth'); };

/* ---------- Booth for two ---------- */
Duo.video = $('#friend'); Duo.mirror = state.mirror;
Duo.video.addEventListener('resize', updateBooth);
Duo.video.addEventListener('loadeddata', updateBooth);

function grabFrame(video, mirror) {
  const c = makeCanvas(video.videoWidth, video.videoHeight), x = c.getContext('2d');
  if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(video, 0, 0);
  return c;
}
async function sendPicture(message, canvas) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .92));
  if (blob) Duo.send({ ...message, data: await blob.arrayBuffer() });
}
async function sendShot(slot) {
  const s = state.shots[slot];
  if (!s || !Duo.on) return;
  for (const [i, c] of (s.parts || [s.canvas]).entries()) await sendPicture({ t: 'photo', slot, id: s.id, part: i, of: s.parts ? 2 : 1 }, c);
}
let lastShare = 0;
function shareSticker(s, final) {   // small updates while dragging, about 20 a second
  if (!final && performance.now() - lastShare < 50) return;
  lastShare = performance.now(); Duo.send({ t: 'sticker', s });
}

/* Whatever arrives from the other browser is checked before it is used. */
const known = (list, id) => typeof id === 'string' && Object.hasOwn(list, id);
function cleanSticker(s) {
  if (!s || typeof s.k !== 'string' || !(known(STICKERS, s.id) || known(WORDS, s.id)) || ![s.x, s.y, s.size, s.rot].every(Number.isFinite)) return null;
  const between = (v, a, b) => Math.min(b, Math.max(a, v));
  return { k: s.k.slice(0, 40), id: s.id, x: between(s.x, 0, 1), y: between(s.y, 0, 1), size: between(s.size, 60, 1100), rot: s.rot };
}
function cleanDesign(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [key, list] of [['layout', LAYOUTS], ['paper', PAPERS], ['frame', FRAMES], ['filter', FILTERS]]) if (known(list, p[key])) out[key] = p[key];
  if (typeof p.caption === 'string') out.caption = p.caption.slice(0, 28);
  if (typeof p.date === 'boolean') out.date = p.date;
  if (Array.isArray(p.stickers)) out.stickers = p.stickers.slice(0, 200).map(cleanSticker).filter(Boolean);
  return out;
}
async function follow(view) {
  if (!['booth', 'decorate', 'print'].includes(view)) return;
  while (moving) await wait(80);
  go(view, { follow: true });
}
async function decode(data) { return photoFromFile(new Blob([data], { type: 'image/jpeg' })); }
const arriving = {};

Duo.onmessage = async m => {
  const slot = Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 6 ? m.slot : null;
  const id = typeof m.id === 'string' ? m.id.slice(0, 40) : null;
  switch (m.t) {
    case 'view': if (m.view !== state.view && state.view !== 'print') follow(m.view); break;
    case 'count':
      if (slot === null || !Number.isInteger(m.n)) break;
      if (state.running && !state.running.remote) { if (Duo.host) break; state.running.stop = true; }  // both pressed: the host's countdown wins
      if (state.view !== 'booth') { follow('booth'); break; }
      state.running = { remote: true }; state.retake = slot;
      showCount(m.n); updateBooth(); break;
    case 'snap': if (slot !== null && id && state.running?.remote && Camera.ready) takeShot(slot, id); break;
    case 'end': if (state.running?.remote) { state.running = null; updateBooth(); if (nextSlot() < 0) toast('That’s the set! Dress it up when you’re ready.'); } break;
    case 'stop': if (state.running) { stopRun(false); state.retake = null; refresh(); toast('Your friend stopped the countdown'); } break;
    case 'clear': state.shots = []; refresh(); break;
    case 'remove':
      if (slot === null) break;
      state.shots[slot] = null; stopRun(false);
      if (!hasShots() && state.view !== 'home') follow('booth'); else refresh();
      break;
    case 'reset': reset(); refresh(); if (state.view !== 'home') follow('booth'); break;
    case 'frame': {
      const c = await decode(m.data).catch(() => null), s = slot !== null && state.shots[slot];
      if (!c || !s || s.base !== id || !s.parts) break;
      const parts = [...s.parts]; parts[1 - Duo.side] = c;
      state.shots[slot] = { ...s, parts, id: id + '-full' };
      refresh(); break;
    }
    case 'photo': {
      if (slot === null || !id) break;
      const parts = (arriving[id] ||= []); parts[m.part ? 1 : 0] = await decode(m.data).catch(() => null);
      if (m.of === 2 && !(parts[0] && parts[1])) break;
      delete arriving[id];
      if (parts[0]) { keepShot(m.of === 2 ? { parts } : { canvas: parts[0] }, slot, id); refresh(); }
      break;
    }
    case 'design': {
      const pick = design.stickers[state.selected]?.k;
      Object.assign(design, cleanDesign(m.patch));
      const at = design.stickers.findIndex(s => s.k === pick); state.selected = at < 0 ? null : at;
      syncFields(); refresh(); break;
    }
    case 'sticker': {
      const s = cleanSticker(m.s), at = s && design.stickers.findIndex(o => o.k === s.k);
      if (!s || at < 0) break;
      const pick = design.stickers[state.selected]?.k;
      design.stickers.splice(at, 1); design.stickers.push(s);
      const now = design.stickers.findIndex(o => o.k === pick); state.selected = now < 0 ? null : now;
      if (state.view === 'decorate') paintStickers();
    }
  }
};

Duo.onstatus = (problem = '') => {
  const step = Duo.status === 'opening' ? 'joining' : Duo.status;
  $$('[data-duo]').forEach(d => { d.hidden = d.dataset.duo !== step; });
  $('#duoTarget').textContent = $('#duoShown').textContent = Duo.code;
  $('#duoLink').textContent = Duo.code ? Duo.link : '';
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  $('#duoProblem').textContent = problem || (Duo.status === 'waiting' && local ? 'This link only works on this computer. To invite someone else, open HAREM from its online address.' : '');
  $('#duoLeave').hidden = Duo.status === 'off';
  $('#duoLeave').textContent = Duo.on ? 'Leave booth for two' : 'Cancel';
  $('#duoShare').hidden = !navigator.share;
  if (Duo.on && !Duo.friendCam && state.running) { stopRun(); toast('Your friend’s camera stopped'); }
  const chip = $('.duochip'); chip.classList.toggle('on', Duo.on);
  chip.textContent = Duo.on ? 'With a friend' : Duo.status === 'off' ? 'Invite a friend' : 'Waiting for a friend';
  updateBooth();
};
Duo.onfriend = async () => {
  $('#duo').close(); stopRun(false); state.retake = null;
  toast(Duo.host ? 'Your friend is here!' : 'You’re in! Say hi to your friend.');
  if (Duo.host) {   // the host's strip becomes the shared one
    Duo.send({ t: 'clear' }); Duo.send({ t: 'design', patch: design });
    for (let i = 0; i < state.shots.length; i++) await sendShot(i);
  } else { history.length = 0; spot = 3; }   // start new stickers somewhere else than the host's
  while (moving) await wait(80);
  go('booth', { follow: true });
};
Duo.onleave = () => {
  stopRun(false); state.retake = null; refresh();
  toast(Duo.host ? 'Your friend left. The same link lets them back in.' : 'The connection ended. Open the invite link to join again.');
};
$('#duoOpen').onclick = () => blockedHere() || Duo.open();
$('#duoLeave').onclick = () => { const was = Duo.on; Duo.leave(); stopRun(false); if (was) { $('#duo').close(); toast('You left the booth for two'); } };
$('#duoJoin').onsubmit = e => {
  e.preventDefault();
  const code = $('#duoCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { $('#duoProblem').textContent = 'Booth codes have 6 letters and numbers.'; return; }
  blockedHere() || Duo.join(code);
};
$('#duoCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(Duo.link); toast('Link copied'); } catch { toast('Copy didn’t work. Select the link below the buttons instead.'); }
};
$('#duoShare').onclick = () => navigator.share({ title: 'HAREM photobooth', text: 'Take a photo strip with me!', url: Duo.link }).catch(() => {});
function blockedHere() {
  if (window.claude) $('#duoProblem').textContent = 'This preview can’t connect two people. It works on your own HAREM site.';
  return !!window.claude;
}
const invite = new URLSearchParams(location.search).get('duo')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
if (invite) {
  window.history.replaceState(null, '', location.pathname);
  $('#duoT').textContent = 'You’re invited!';
  $('#duoIntro').textContent = 'A friend wants to take a photo strip with you. Press Join and allow your camera. If the camera won’t open, use this link in Chrome or Safari instead of inside a chat app.';
  $('#duoOpen').hidden = true; $('#duoCode').value = invite;
}
Duo.onstatus();
if (invite) $('#duo').showModal();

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
