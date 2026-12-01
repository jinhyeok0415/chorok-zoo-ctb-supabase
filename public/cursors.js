/*
 * 실시간 커서 / 접속자 표시 - Supabase Realtime 버전
 *
 * - 접속자 목록  : Presence  (들어올 때 한 번만 track)
 * - 커서 위치    : Broadcast (움직일 때만, 인원에 맞춰 간격 자동 조절)
 *
 * Supabase는 "보낸 메시지 1개 + 받는 사람 수만큼"을 메시지로 세고,
 * 무료 플랜은 프로젝트 전체에서 초당 100개까지예요. 그래서 N명이 있는 방에서는
 * 한 사람이 보내는 간격을 N*N / EVENT_BUDGET 초로 늘려서 한도를 지켜요.
 */
(function () {
  'use strict';

  const CFG = window.CTB_CONFIG || {};
  const SCREEN_NAMES = { home: '홈', animals: '동물 친구들', ticket: '입장권 예매', done: '예매 완료' };
  const PALETTE = [
    '#E5484D', '#0090FF', '#8E4EC6', '#12A594', '#D6409F', '#F76B15',
    '#3E63DD', '#46A758', '#E54666', '#0D74CE', '#AB4ABA', '#AD7F58',
  ];
  const HEX = /^#[0-9a-fA-F]{6}$/;

  const MIN_INTERVAL = 110;      // ms: 아무리 빨라도 이보다 자주 보내지 않아요
  const MAX_INTERVAL = 2500;     // ms: 사람이 많아도 이보다 드물게는 보내지 않아요
  const CONNECT_TIMEOUT = 8000;  // ms: 이 시간 안에 연결이 안 되면 실시간 없이 먼저 입장시켜요
  const MAX_FACES = 4;
  const EVENT_BUDGET = Math.min(90, Math.max(5, Number(CFG.EVENT_BUDGET) || 30));

  const layer = document.getElementById('cursor-layer');
  const countEl = document.getElementById('online-count');
  const onlineEl = document.getElementById('online');
  const pileEl = document.getElementById('facepile');
  const footer = document.querySelector('.footer');

  /* ---------------- room ---------------- */

  function roomLabel() {
    const q = new URLSearchParams(location.search).get('room');
    const raw = String(q || CFG.ROOM || 'zoo').trim().replace(/[^0-9A-Za-z가-힣_-]/g, '').slice(0, 30);
    return raw || 'zoo';
  }
  // 채널 이름은 영문·숫자만 쓰도록 바꿔서 어떤 환경에서도 안전하게
  function topicFor(label) {
    return 'ctb-' + [...label].map((ch) => (/[0-9A-Za-z_-]/.test(ch) ? ch : '~' + ch.codePointAt(0).toString(36))).join('');
  }

  /* ---------------- state ---------------- */

  const ROOM = roomLabel();
  const TOPIC = topicFor(ROOM);

  let client = null;
  let channel = null;
  let me = null;               // { id, nickname, color, joinedAt }
  let joined = false;          // 닉네임을 정하고 입장했는지
  let subscribed = false;      // 실시간 채널에 연결됐는지
  let resolveJoin = () => {};

  /** @type {Map<string, {user: object, cursor: object|null, el: HTMLElement, label: HTMLElement, path: SVGPathElement, shown: boolean}>} */
  const peers = new Map();
  const pendingCursor = new Map(); // 아직 접속자 목록에 없는 사람의 커서 (메시지가 먼저 도착한 경우)
  const goneUntil = new Map();     // 방금 나간 사람은 잠깐 다시 만들지 않아요

  const currentScreen = () => (window.ZooApp ? window.ZooApp.screen() : 'home');
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const genId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

  function configured() {
    return Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_KEY && window.supabase && window.supabase.createClient);
  }

  /* ---------------- colors ---------------- */

  function pickColor(used) {
    const free = PALETTE.filter((c) => !used.has(c.toLowerCase()));
    const list = free.length ? free : PALETTE;
    return list[Math.floor(Math.random() * list.length)];
  }

  function usedColors(except) {
    const used = new Set();
    for (const p of peers.values()) if (p.user.id !== except) used.add(p.user.color.toLowerCase());
    return used;
  }

  // 동시에 들어와서 같은 색을 골랐다면, 나중에 들어온 사람이 다른 색으로 바꿔요
  function resolveColorConflict() {
    if (!me) return;
    const older = [...peers.values()].some((p) => p.user.color.toLowerCase() === me.color.toLowerCase()
      && (p.user.joinedAt < me.joinedAt || (p.user.joinedAt === me.joinedAt && p.user.id < me.id)));
    if (!older) return;
    const used = usedColors(null);
    used.add(me.color.toLowerCase());
    me.color = pickColor(used);
    trackMe();
    refreshCount();
  }

  /* ---------------- header: count + face pile ---------------- */

  function setStatus(on, note) {
    if (!onlineEl) return;
    onlineEl.title = on
      ? `실시간 연결됨 · 방: ${ROOM}`
      : `실시간 연결 안 됨${note ? ' (' + note + ')' : ''} · 방: ${ROOM}`;
  }

  function refreshCount() {
    countEl.textContent = String(joined ? peers.size + 1 : 1);
    renderPile();
  }

  function renderPile() {
    if (!me || !joined) {
      pileEl.replaceChildren();
      return;
    }
    const people = [me, ...[...peers.values()].map((p) => p.user)];
    const shown = people.length > MAX_FACES ? people.slice(0, MAX_FACES - 1) : people;
    const faces = shown.map((u) => {
      const face = document.createElement('span');
      face.className = 'face';
      face.style.background = u.color;
      face.textContent = [...u.nickname][0] || '?';
      face.title = u.nickname;
      return face;
    });
    if (people.length > shown.length) {
      const more = document.createElement('span');
      more.className = 'face more';
      more.textContent = '+' + (people.length - shown.length);
      faces.push(more);
    }
    pileEl.replaceChildren(...faces);
  }

  /* ---------------- other people's cursors ---------------- */

  function makeCursorEl(user) {
    const root = document.createElement('div');
    root.className = 'rc is-hidden';
    root.style.setProperty('--who', user.color);
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 18');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '18');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M1.5 1.5v13.2l3.6-3.3 2.4 5.4 2.4-1-2.4-5.3h5.1Z');
    path.setAttribute('fill', user.color);
    path.setAttribute('stroke', '#fff');
    path.setAttribute('stroke-width', '1.4');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    const label = document.createElement('span');
    label.className = 'rc-label';
    label.style.background = user.color;
    label.textContent = user.nickname;
    root.append(svg, label);
    layer.append(root);
    return { root, label, path };
  }

  function addPeer(user) {
    const { root, label, path } = makeCursorEl(user);
    const peer = { user, cursor: pendingCursor.get(user.id) || null, el: root, label, path, shown: false };
    pendingCursor.delete(user.id);
    peers.set(user.id, peer);
    renderPeer(peer);
    return peer;
  }

  function updatePeerUser(peer, user) {
    const colorChanged = peer.user.color !== user.color;
    const nameChanged = peer.user.nickname !== user.nickname;
    peer.user = user;
    if (colorChanged) {
      peer.el.style.setProperty('--who', user.color);
      peer.path.setAttribute('fill', user.color);
      peer.label.style.background = user.color;
    }
    if (colorChanged || nameChanged) renderPeer(peer);
  }

  function removePeer(id) {
    const peer = peers.get(id);
    pendingCursor.delete(id);
    if (!peer) return;
    peer.el.remove();
    peers.delete(id);
  }

  function clearPeers() {
    for (const id of [...peers.keys()]) removePeer(id);
    pendingCursor.clear();
  }

  function docHeight() {
    return footer.getBoundingClientRect().bottom + window.scrollY;
  }

  function renderPeer(peer) {
    const c = peer.cursor;
    if (!c) {
      peer.el.classList.add('is-hidden');
      peer.shown = false;
      return;
    }
    const width = document.documentElement.clientWidth;
    const x = Math.max(0, Math.min(width - 20, width / 2 + c.dx));
    const y = Math.max(0, Math.min(docHeight() - 24, c.y));

    // 다음 위치가 올 때까지 걸리는 시간만큼 천천히 미끄러져서, 띄엄띄엄 와도 부드럽게 보여요
    peer.el.style.setProperty('--rc-dur', clamp(c.t || 120, 90, 1500) + 'ms');

    if (!peer.shown) {
      peer.el.style.transition = 'none';
      peer.el.style.transform = `translate(${x}px, ${y}px)`;
      void peer.el.offsetWidth;
      peer.el.style.transition = '';
      peer.shown = true;
    } else {
      peer.el.style.transform = `translate(${x}px, ${y}px)`;
    }

    const away = c.screen !== currentScreen();
    peer.el.classList.toggle('is-away', away);
    peer.el.classList.remove('is-hidden');
    peer.label.textContent = away ? `${peer.user.nickname} · ${SCREEN_NAMES[c.screen] || ''}` : peer.user.nickname;
    peer.el.classList.toggle('is-flip', x + 16 + peer.label.offsetWidth + 8 > width);
  }

  function renderAll() {
    for (const peer of peers.values()) renderPeer(peer);
  }

  /* ---------------- receiving ---------------- */

  function cleanUser(p, key) {
    if (!p || typeof p !== 'object' || typeof key !== 'string' || !key) return null;
    const nickname = typeof p.nickname === 'string' ? [...p.nickname.trim()].slice(0, 10).join('') : '';
    if (!nickname) return null;
    const color = typeof p.color === 'string' && HEX.test(p.color) ? p.color : PALETTE[0];
    const joinedAt = Number.isFinite(p.joinedAt) ? p.joinedAt : 0;
    return { id: key, nickname, color, joinedAt };
  }

  function onSync() {
    if (!channel || !me) return;
    const state = channel.presenceState();
    const seen = new Set();
    let added = false;
    const now = Date.now();
    for (const [key, list] of Object.entries(state)) {
      if (key === me.id || !Array.isArray(list) || !list.length) continue;
      if ((goneUntil.get(key) || 0) > now) continue;
      const user = cleanUser(list[list.length - 1], key);
      if (!user) continue;
      seen.add(key);
      const existing = peers.get(key);
      if (existing) updatePeerUser(existing, user);
      else { addPeer(user); added = true; }
    }
    for (const id of [...peers.keys()]) if (!seen.has(id)) removePeer(id);
    resolveColorConflict();
    refreshCount();
    if (added) queueResend(); // 새로 들어온 사람에게 내 커서 위치를 한 번 알려 줘요
  }

  function numOr(v, d) { return Number.isFinite(v) ? v : d; }

  function onCursor(msg) {
    const p = msg && msg.payload;
    if (!p || typeof p.id !== 'string' || (me && p.id === me.id)) return;
    if (!Number.isFinite(p.dx) || !Number.isFinite(p.y) || typeof p.s !== 'string' || !(p.s in SCREEN_NAMES)) return;
    const cursor = { dx: clamp(p.dx, -5000, 5000), y: clamp(p.y, 0, 100000), screen: p.s, t: clamp(numOr(p.t, 120), 60, 3000) };
    const peer = peers.get(p.id);
    if (peer) {
      peer.cursor = cursor;
      renderPeer(peer);
    } else if (!goneUntil.has(p.id)) {
      pendingCursor.set(p.id, cursor);
    }
  }

  function onHide(msg) {
    const id = msg && msg.payload && msg.payload.id;
    const peer = peers.get(id);
    pendingCursor.delete(id);
    if (!peer) return;
    peer.cursor = null;
    renderPeer(peer);
  }

  function onBye(msg) {
    const id = msg && msg.payload && msg.payload.id;
    if (typeof id !== 'string') return;
    goneUntil.set(id, Date.now() + 5000);
    removePeer(id);
    refreshCount();
  }

  /* ---------------- connection ---------------- */

  function trackMe() {
    if (!channel || !subscribed || !me) return;
    try {
      const r = channel.track({ nickname: me.nickname, color: me.color, joinedAt: me.joinedAt });
      if (r && r.catch) r.catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function connect() {
    client = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    channel = client.channel(TOPIC, {
      config: { broadcast: { self: false, ack: false }, presence: { key: me.id } },
    });
    channel
      .on('presence', { event: 'sync' }, onSync)
      .on('broadcast', { event: 'c' }, onCursor)
      .on('broadcast', { event: 'h' }, onHide)
      .on('broadcast', { event: 'b' }, onBye)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          setStatus(true);
          me.color = pickColor(usedColors(null));
          trackMe();
          resolveJoin(false);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          subscribed = false;
          setStatus(false, status);
          clearPeers();
          refreshCount();
          resolveJoin(true); // 첫 연결이 바로 실패하면 기다리게 하지 않고 먼저 입장시켜요
        }
      });
  }

  function join(nickname) {
    const name = [...String(nickname || '').trim()].slice(0, 10).join('');
    if (!name) return Promise.resolve({ ok: false, message: '닉네임을 입력해 주세요.' });
    return new Promise((resolve) => {
      let done = false;
      const finish = (offline) => {
        if (done) return;
        done = true;
        resolve({ ok: true, offline });
      };
      me = { id: genId(), nickname: name, color: pickColor(new Set()), joinedAt: Date.now() };
      joined = true;
      refreshCount();
      if (!configured()) {
        console.warn('[실시간] public/config.js 에 SUPABASE_URL / SUPABASE_KEY 가 비어 있어서 실시간 커서 없이 동작해요. SUPABASE_SETUP.md 를 보세요.');
        setStatus(false, '설정 안 됨');
        finish(true);
        return;
      }
      resolveJoin = finish;
      try {
        connect();
      } catch (err) {
        console.warn('[실시간] 연결을 시작하지 못했어요:', err);
        setStatus(false, '연결 실패');
        finish(true);
        return;
      }
      // 연결이 늦어도 학생을 오래 기다리게 하지 않고 먼저 입장시켜요. 연결되면 자동으로 이어져요.
      setTimeout(() => finish(true), CONNECT_TIMEOUT);
    });
  }

  function leave() {
    try {
      if (channel && subscribed && me) {
        channel.send({ type: 'broadcast', event: 'b', payload: { id: me.id } });
        channel.untrack();
      }
    } catch (_) { /* ignore */ }
    try { if (client && channel) client.removeChannel(channel); } catch (_) { /* ignore */ }
  }

  /* ---------------- sending my cursor ---------------- */

  let pointer = null; // { clientX, clientY } (뷰포트 좌표)
  let lastSent = 0;
  let lastKey = '';
  let timer = null;
  let resendTimer = null;

  // 방에 N명이면 한 번 보낼 때 N개의 메시지(보낸 1 + 받는 N-1)가 쓰이고 모두가 보내니 N*N/간격
  function sendInterval() {
    const n = peers.size + 1;
    return clamp(Math.round((n * n / EVENT_BUDGET) * 1000), MIN_INTERVAL, MAX_INTERVAL);
  }

  function canSend() {
    return joined && subscribed && channel && peers.size > 0 && !document.hidden;
  }

  function payload() {
    const width = document.documentElement.clientWidth;
    return {
      id: me.id,
      dx: Math.round(pointer.clientX - width / 2),
      y: Math.round(pointer.clientY + window.scrollY),
      s: currentScreen(),
      t: sendInterval(),
    };
  }

  function push(event, body) {
    try {
      const r = channel.send({ type: 'broadcast', event, payload: body });
      if (r && r.catch) r.catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function sendNow(force) {
    if (!canSend() || !pointer) return;
    const p = payload();
    const key = `${p.dx},${p.y},${p.s}`;
    if (!force && key === lastKey) return;
    lastKey = key;
    lastSent = Date.now();
    push('c', p);
  }

  function scheduleSend() {
    if (!joined) return;
    const wait = sendInterval() - (Date.now() - lastSent);
    if (wait <= 0) {
      clearTimeout(timer);
      timer = null;
      sendNow(false);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        sendNow(false);
      }, wait);
    }
  }

  function queueResend() {
    if (resendTimer || !pointer) return;
    resendTimer = setTimeout(() => {
      resendTimer = null;
      sendNow(true);
    }, 80 + Math.random() * 400);
  }

  function hideMine() {
    pointer = null;
    lastKey = '';
    clearTimeout(timer);
    timer = null;
    if (canSend()) push('h', { id: me.id });
  }

  window.addEventListener('pointermove', (e) => {
    pointer = { clientX: e.clientX, clientY: e.clientY };
    scheduleSend();
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    pointer = { clientX: e.clientX, clientY: e.clientY };
    scheduleSend();
  }, { passive: true });

  window.addEventListener('scroll', () => {
    if (pointer) scheduleSend();
  }, { passive: true });

  document.documentElement.addEventListener('mouseleave', hideMine);
  window.addEventListener('blur', hideMine);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideMine(); });

  window.addEventListener('resize', renderAll);
  window.addEventListener('pagehide', leave);

  window.addEventListener('zoo:screen', () => {
    renderAll();
    if (pointer) sendNow(true);
  });

  setStatus(false, '입장 전');

  window.CTBCursors = {
    join,
    // 점검·문제 해결용 (브라우저 콘솔에서 CTBCursors.status() )
    status: () => ({ room: ROOM, topic: TOPIC, configured: configured(), subscribed, peers: peers.size, interval: sendInterval(), budget: EVENT_BUDGET }),
  };
})();
