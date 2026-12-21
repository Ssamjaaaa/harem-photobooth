/* HAREM camera: opening, switching and closing the webcam, plus plain-language errors. */

const Camera = {
  video: null, stream: null, devices: [], index: 0, token: 0,

  get ready() { return !!this.stream && this.video.videoWidth > 0; },

  async open() {
    const token = ++this.token;
    this.stop(false);
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no api'), { name: 'Unsupported' });
    const pick = this.devices[this.index]?.deviceId;
    const size = { width: { ideal: 1280 }, height: { ideal: 960 } };
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: pick ? { ...size, deviceId: { exact: pick } } : { ...size, facingMode: 'user' }
    });
    if (token !== this.token) { stream.getTracks().forEach(t => t.stop()); return false; }  // left the booth meanwhile
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    this.devices = all.filter(d => d.kind === 'videoinput' && d.deviceId);
    const now = stream.getVideoTracks()[0].getSettings().deviceId;
    this.index = Math.max(0, this.devices.findIndex(d => d.deviceId === now));
    stream.getVideoTracks()[0].onended = () => { this.stop(); this.onlost?.(); };
    return true;
  },

  next() { this.index = (this.index + 1) % this.devices.length; return this.open(); },

  stop(cancel = true) {
    if (cancel) this.token++;
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  },

  /* Returns the full frame; layouts crop it later, so changing layout never loses anything. */
  grab(mirror) {
    const v = this.video, c = makeCanvas(v.videoWidth, v.videoHeight), ctx = c.getContext('2d');
    if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0);
    return c;
  },

  explain(err) {
    const own = 'Or use photos you already have.';
    if (window.claude) return ['This preview can’t use a camera', 'Add photos to try the booth here. The camera works when you run HAREM on your own computer or site.'];
    switch (err?.name) {
      case 'NotAllowedError': case 'SecurityError':
        return ['The camera is blocked', `Click the camera icon in your browser’s address bar, choose Allow, then press Try again. ${own}`];
      case 'NotFoundError': case 'OverconstrainedError':
        return ['No camera found', `Plug in or turn on a webcam, then press Try again. ${own}`];
      case 'NotReadableError': case 'AbortError':
        return ['Another app is using the camera', `Close Zoom, Meet or any other camera app, then press Try again. ${own}`];
      case 'Unsupported':
        return ['The camera needs a secure page', `Open HAREM from https:// or http://localhost in an up-to-date browser. ${own}`];
      case 'Lost':
        return ['The camera disconnected', `Check the cable or your camera settings, then press Try again. ${own}`];
      default:
        return ['The camera didn’t start', `Press Try again. ${own}`];
    }
  }
};

async function photoFromFile(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = makeCanvas(bmp.width * k, bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

const Sound = {
  on: true, ctx: null,
  tone(freq, dur, type = 'square', vol = .05) {
    if (!this.on) return;
    try {
      const a = this.ctx ||= new AudioContext(), o = a.createOscillator(), g = a.createGain();
      a.resume();
      o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, a.currentTime);
      g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur);
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
    } catch { /* sound is a nicety */ }
  },
  tick() { this.tone(660, .12); },
  snap() { this.tone(1400, .05, 'sawtooth', .08); setTimeout(() => this.tone(300, .09, 'sawtooth', .06), 60); }
};
