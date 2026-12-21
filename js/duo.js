/* HAREM duo: a booth for two. Two browsers connect directly (WebRTC) using a short booth code.
   PeerJS's free public server only introduces them to each other. If you run your own PeerJS
   server, set its options in window.HAREM_PEER before this file loads. */

const Duo = {
  peer: null, conn: null, call: null, code: '', host: false,
  friendCam: false, friendMirror: true, video: null, status: 'off',   // off | opening | waiting | joining | on
  onmessage() {}, onstatus() {}, onfriend() {}, onleave() {},

  get on() { return this.status === 'on'; },
  get side() { return this.host ? 0 : 1; },                           // host stands on the left
  get ready() { return this.on && this.friendCam && this.video.videoWidth > 0; },
  get link() { return `${location.origin === 'null' || location.protocol === 'file:' ? location.href.split(/[?#]/)[0] : location.origin + location.pathname}?duo=${this.code}`; },

  set(status, problem = '') { this.status = status; this.onstatus(problem); },

  library() {
    return this.loading ||= new Promise((ok, no) => {
      const s = Object.assign(document.createElement('script'), { src: 'js/vendor/peerjs.min.js', onload: ok, onerror: () => { this.loading = null; no(new Error('library')); } });
      document.head.append(s);
    });
  },

  async open() {
    this.leave(true); this.host = true;
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    this.code = [...crypto.getRandomValues(new Uint8Array(6))].map(n => abc[n % abc.length]).join('');
    this.set('opening');
    await this.connect('harem-booth-' + this.code);
  },
  async join(code) {
    this.leave(true); this.host = false; this.code = code;
    this.set('joining');
    await this.connect();
  },

  async connect(id) {
    const turn = this.turn = {};
    try { await this.library(); } catch { return this.fail('The booth for two couldn’t load. Refresh the page and try again.'); }
    if (turn !== this.turn) return;
    const peer = this.peer = id ? new Peer(id, window.HAREM_PEER || {}) : new Peer(window.HAREM_PEER || {});
    peer.on('open', () => {
      if (peer !== this.peer) return;
      if (this.host) { if (!this.on) this.set('waiting'); } else if (!this.conn) { this.set('joining'); this.dial(); }
    });
    peer.on('connection', c => this.answer(c));
    peer.on('call', call => {
      if (peer !== this.peer || call.peer !== this.conn?.peer) return call.close();
      call.answer(Camera.stream || undefined); this.watch(call);
    });
    peer.on('disconnected', () => { if (peer === this.peer && !peer.destroyed) setTimeout(() => this.wake(), 1500); });
    peer.on('error', e => {
      if (peer !== this.peer) return;
      if (e.type === 'unavailable-id' && this.host) { if (!this.on && this.status === 'opening') this.open(); return; }
      if (e.type === 'peer-unavailable') {
        this.set('joining', 'That booth isn’t open yet. Ask your friend to keep HAREM open. Trying again…');
        clearTimeout(this.redial); this.redial = setTimeout(() => peer === this.peer && this.dial(), 3000);
      } else if (e.type === 'browser-incompatible') this.fail('This browser can’t connect two booths. Try an up-to-date Chrome, Edge or Safari.');
      else if (!this.on && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        this.set(this.status, 'Can’t reach the connection service. Check your internet. Trying again…');
        clearTimeout(this.redial);
        this.redial = setTimeout(() => { if (peer === this.peer && peer.destroyed) this.connect(id); }, 4000);   // PeerJS gives up; start over with the same code
      }
    });
  },
  wake() { if (this.peer && this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect(); },

  dial() {
    if (this.conn?.open) return;
    const conn = this.peer.connect('harem-booth-' + this.code, { reliable: true });
    if (conn) this.bind(conn);
    clearTimeout(this.slow);
    this.slow = setTimeout(() => { if (this.status === 'joining') this.set('joining', 'This is taking a while. If it doesn’t connect, both of you should try another Wi-Fi or mobile data.'); }, 15000);
  },
  answer(conn) {
    if (!this.host) return conn.close();
    if (this.on) return conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); });
    this.bind(conn);
  },
  bind(conn) {
    this.conn = conn;
    conn.on('open', () => {
      if (conn !== this.conn) return;
      clearTimeout(this.slow); this.heard = Date.now();
      this.set('on'); this.onfriend(); this.cameraChanged();
      clearInterval(this.beat);
      this.beat = setInterval(() => { this.send({ t: 'ping' }); if (Date.now() - this.heard > 25000) this.lost(); }, 4000);
    });
    conn.on('data', m => {
      if (conn !== this.conn || !m || typeof m !== 'object') return;
      this.heard = Date.now();
      if (m.t === 'ping') return;
      if (m.t === 'bye') return this.lost();
      if (m.t === 'full') return this.fail('This booth already has two people in it.');
      if (m.t === 'cam') {
        const was = this.friendCam;
        this.friendCam = !!m.on; this.friendMirror = !!m.mirror;
        if (!m.on) this.unwatch(); else if (m.fresh || !was) this.ring();
        return this.onstatus();
      }
      this.onmessage(m);
    });
    conn.on('close', () => { if (conn === this.conn) this.lost(); });
  },
  send(m) { if (this.on && this.conn?.open) this.conn.send(m); },

  /* ----- pictures ----- */
  cameraChanged(fresh = true) {
    if (!this.on) return;
    this.send({ t: 'cam', on: !!Camera.stream, mirror: this.mirror, fresh });
    if (fresh) this.ring();
  },
  ring() {                                                            // the host always places the call
    if (!this.host || !this.on || !Camera.stream || !this.friendCam) return;
    const call = this.peer.call(this.conn.peer, Camera.stream);
    if (call) this.watch(call);
  },
  watch(call) {
    const old = this.call; this.call = call; old?.close();
    call.on('stream', s => {
      if (call !== this.call || this.video.srcObject === s) return;
      this.video.srcObject = s; this.video.play().catch(() => {});
    });
  },
  unwatch() { const c = this.call; this.call = null; c?.close(); if (this.video) this.video.srcObject = null; },

  /* ----- leaving ----- */
  lost() {
    if (!this.on) return;
    clearInterval(this.beat); this.unwatch(); this.friendCam = false;
    const c = this.conn; this.conn = null; c?.close();
    if (this.host) { this.set('waiting'); this.wake(); } else { this.leave(true); }
    this.onleave();
  },
  fail(problem) { this.leave(true); this.onstatus(problem); },
  leave(quiet) {
    this.turn = null; clearInterval(this.beat); clearTimeout(this.redial); clearTimeout(this.slow);
    this.send({ t: 'bye' });
    this.unwatch(); this.friendCam = false;
    const p = this.peer; this.peer = this.conn = null; this.status = 'off';
    if (p) setTimeout(() => p.destroy(), 300);                        // give the goodbye time to leave
    if (!quiet) this.onstatus();
  }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) Duo.wake(); });
addEventListener('pagehide', e => { if (!e.persisted) Duo.send({ t: 'bye' }); });
