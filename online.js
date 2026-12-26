// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does one tank for flying and shooting make every second a choice, and is that fun for a whole round?
// Date: 2026-12-25
// Online play, for up to six. One player hosts, and their page runs the whole fight with the same code as a round on
// your own. The others send what their hands do, and show what the host says happened. Browsers talk straight to each
// other (WebRTC); the PeerJS server only introduces them. Nothing here is fetched or runs until someone hosts or joins.
// In order: the wire, the room, the host's side of a round, the client's side, the boxes you type in, the screens.
'use strict';

// ---- The wire: a sure lane that delivers everything in order, and a fast one that never waits for what got lost ----
const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const PEERJS_HASH = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'; // the browser refuses the file if it is ever anything else
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]; // these tell a browser its own address from outside; the game never passes through them
const ROOM = 'overburn-', LETTERS = 'BCDFGHJKMNPQRSTVWXYZ'; // no vowels, so no words; no L, so nothing reads like a 1
const TALK = 1;  // what the messages below mean. Both pages must agree, so a page from an older version is told to reload
const SEATS = 6;
let peer = null, turn = 0;      // this page's line to the PeerJS server. turn goes up each time you leave, so what still trickles in from the last room is ignored
const links = [], inbox = [];   // host: a link for each client, by seat; client: links[0] is the host. inbox: what came in since the last step
const to1 = v => Math.round(v * 10) / 10, to3 = v => Math.round(v * 1e3) / 1e3, to4 = v => Math.round(v * 1e4) / 1e4;
const letters = n => [...crypto.getRandomValues(new Uint8Array(n))].map(v => LETTERS[v % LETTERS.length]).join('');

let fetched = null;
function library() { // PeerJS, fetched the first time someone hosts or joins
  return fetched = fetched || new Promise((ok, no) => {
    const s = document.createElement('script'), give = () => { clearTimeout(t); fetched = null; s.remove(); no({ type: 'library' }); }, t = setTimeout(give, 12000);
    s.src = PEERJS; s.integrity = PEERJS_HASH; s.crossOrigin = 'anonymous'; s.onerror = give;
    s.onload = () => { clearTimeout(t); if (window.peerjs) ok(); else give(); }; document.head.append(s);
  });
}
function dial(id) { // a line to the PeerJS server, under this name
  return new Promise((ok, no) => {
    const p = peer = new peerjs.Peer(id, { config: { iceServers: STUN } }), t = setTimeout(() => no({ type: 'network' }), 15000);
    p.on('open', () => { clearTimeout(t); ok(); }); p.on('error', e => { clearTimeout(t); no(e); });
  });
}
const newLink = conn => ({ conn, turn, fast: null, id: -1, in: false, up: false, heard: clock.now(), ping: 0, asked: new Map(), q: [], got: 0, ack: 0, keys: 0, aim: 0, lag: 0, idle: 0, still: false, low: 99, extra: 0, tap: { punch: 0, swap: 0 } });
function wire(L) { // both ends open the fast lane under the same number, on the connection PeerJS has already made
  L.up = true; L.heard = clock.now();
  try {
    const f = L.fast = L.conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
    f.onmessage = e => { let m = null; try { m = JSON.parse(e.data); } catch (err) { m = null; } hear(L, m); };
  } catch (e) { L.fast = null; } // without it, everything takes the sure lane
}
function sure(L, m) { if (L && L.conn.open) L.conn.send(m); }
function quick(L, m) {
  const f = L.fast; if (!f || f.readyState !== 'open') { sure(L, m); return; }
  if (f.bufferedAmount < 16000) try { f.send(JSON.stringify(m)); } catch (e) { L.fast = null; } // a clogged line gets the next one instead
}
function hear(L, m) { if (tune.online_lag > 0) setTimeout(() => take(L, m), tune.online_lag); else take(L, m); }
function take(L, m) {
  if (L.turn !== turn || !Array.isArray(m)) return; L.heard = clock.now();
  if (m[0] === 'ping') { quick(L, ['pong', m[1]]); if (Array.isArray(m[2])) for (const [id, ms] of m[2]) { const s = room.seats[id]; if (s) s.ping = ms; } } // answered at once, not on the next step
  else if (m[0] === 'pong') { const at = L.asked.get(m[1]); if (at !== undefined) { const ms = (clock.now() - at) * 1000; L.ping = L.ping ? lerp(L.ping, ms, .35) : ms; L.asked.clear(); } }
  else inbox.push([L, m]);
  nudge();
}
let beatAt = null; // a hidden tab's own timers all but stop. A worker's do not, so a host can look at another tab and the fight goes on
function beat(on) {
  if (!on) { if (beatAt) beatAt.terminate(); beatAt = null; return; } if (beatAt) return;
  try { beatAt = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 8)'], { type: 'text/javascript' }))); beatAt.onmessage = nudge; } catch (e) { beatAt = null; } // no worker here: what the others send keeps it going
}
function nudge() { if (net.on && clock.now() - last > .03) tick(false); } // the steps only: when there is something to see, the page's own frames draw it

// ---- The room ---------------------------------------------------------------------------------
const room = { code: '', level: 'normal', bots: true, live: false, rounds: 0, seats: [] }; // what the lobby shows. seats: { id, name, ping }, yours among them
const net = {
  on: false, host: false,  // in a room; and whether it is yours
  round: false,            // in an online round, from the countdown to the scores
  get hosting() { return this.round && this.host; }, get mirror() { return this.round && !this.host; }, // this page runs the round, or shows it
  id: 0, names: [], menu: false,
};
let myName = ''; try { myName = tidyName(localStorage.getItem('overburn.name') || ''); } catch (e) { myName = ''; }
function tidyName(s) { return [...String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trimStart()].slice(0, 12).join('').toUpperCase(); }
function tidyCode(s) { const m = /room=([a-z]{5})/i.exec(s); return (m ? m[1] : String(s).replace(/[^a-z]/gi, '')).slice(0, 5).toUpperCase(); } // a whole link pasted in works too
const linkFor = code => location.protocol.startsWith('http') ? location.origin + location.pathname + '?room=' + code : ''; // a page opened as a file has no address to share
const seated = () => room.seats.filter(Boolean);
function called(name, id) { // what a seat is called: a name nobody else has
  const want = tidyName(name).trim() || `PLAYER ${id + 1}`; let s = want, n = 2;
  while (room.seats.some(p => p && p.id !== id && p.name === s)) s = `${want.slice(0, 10)} ${n++}`; return s;
}
function post() { for (const L of links) if (L) sure(L, ['room', L.id, room.code, room.level, room.bots, room.live, seated().map(s => [s.id, s.name, s.ping])]); }

net.open = async () => { // host a room under a new code
  const mine = ++turn; wait('OPENING A ROOM', 'Asking the room server for a code'); net.on = net.host = true;
  try {
    await library(); if (mine !== turn) return;
    for (let go = 0; ; go++) {
      const code = letters(5);
      try { await dial(ROOM + code); room.code = code; break; } catch (e) { if (mine !== turn) return; if (e.type !== 'unavailable-id' || go > 4) throw e; }
    }
    if (mine !== turn) return;
  } catch (e) { if (mine === turn) notice(...why(e)); return; }
  net.id = 0; room.seats = [{ id: 0, name: called(myName, 0), ping: 0 }]; room.live = false; room.rounds = 0; links.length = 0; beat(true);
  peer.on('connection', conn => {
    const L = newLink(conn); conn.on('data', m => hear(L, m)); conn.on('open', () => wire(L)); conn.on('close', () => inbox.push([L, ['bye']])); conn.on('error', () => { L.heard = -99; });
  });
  scene = 'lobby'; sfx('ready');
};
net.join = async given => { // into someone's room, by its code
  const code = tidyCode(given), mine = ++turn; if (code.length < 5) { notice('CHECK THE CODE', 'A room code is five letters.', 'join'); return; }
  room.code = code; codeBox.value = code; wait('JOINING ' + code, 'Looking for the host'); net.on = true; net.host = false;
  try {
    await library(); if (mine !== turn) return;
    await dial(ROOM + 'guest-' + letters(12)); if (mine !== turn) return;
    const L = newLink(peer.connect(ROOM + code, { reliable: true, serialization: 'json' })), conn = L.conn; links.length = 0; links[0] = L;
    await new Promise((ok, no) => {
      const t = setTimeout(() => no({ type: 'blocked' }), 20000), stop = e => { clearTimeout(t); no(e); };
      peer.on('error', stop); conn.on('error', stop); conn.on('close', () => { stop({ type: 'blocked' }); inbox.push([L, ['bye', 'lost']]); });
      conn.on('data', m => hear(L, m)); conn.on('open', () => { clearTimeout(t); wire(L); ok(); });
    });
    if (mine !== turn) return; beat(true); sure(L, ['hi', TALK, myName]);
    try { history.replaceState(null, '', '?room=' + code); } catch (e) { room.code = code; } // so a reload comes back here; a page opened as a file cannot
  } catch (e) { if (mine === turn) notice(...why(e)); }
};
function why(e) { // what went wrong, in words, and where to go from there
  const k = e && e.type;
  if (k === 'peer-unavailable') return ['NO ROOM THERE', `Nobody is hosting ${room.code} right now. Check the code, or ask for a new link.`, 'join'];
  if (k === 'blocked' || k === 'negotiation-failed' || k === 'connection-closed') return ['CANNOT REACH THE HOST', 'One of the two networks blocks direct connections. Another Wi-Fi or a phone hotspot can help.', 'join'];
  if (k === 'browser-incompatible') return ['NOT IN THIS BROWSER', 'This browser cannot connect straight to another one.', 'title'];
  if (k === 'library') return ['NO CONNECTION', 'The connection library did not load. Check your internet, then try again.', 'title'];
  return ['NO CONNECTION', 'The room server did not answer. Check your internet, then try again.', 'title'];
}
net.leave = (now = false) => { // out of the room, whichever side you are on
  const p = peer, all = links.filter(Boolean); turn++; peer = null; for (const L of all) sure(L, ['bye']);
  if (p) { if (now) p.destroy(); else setTimeout(() => p.destroy(), 250); } // a moment for the goodbye to get out
  links.length = inbox.length = 0; room.seats = []; room.live = false; net.on = net.host = net.round = net.menu = false; net.id = ME = 0; beat(false);
  try { if (new URLSearchParams(location.search).has('room')) history.replaceState(null, '', location.pathname); } catch (e) { room.live = false; }
};
addEventListener('pagehide', () => { if (net.on) { hideBoxes(); net.leave(true); toTitle(); } }); // and if the browser ever brings this page back, it is at the title

const HEARD = { // what a client can say to the host
  hi(L, talk, name) {
    if (L.id >= 0) return; let id = 1; while (room.seats[id]) id++;
    const no = talk !== TALK ? 'version' : id >= SEATS ? 'full' : ''; if (no) { sure(L, ['no', no]); setTimeout(() => L.conn.close(), 600); return; }
    L.id = id; L.in = false; links[id] = L; room.seats[id] = { id, name: called(name, id), ping: 0 }; if (!net.round) sfx('crate'); post();
  },
  name(L, name) { const s = room.seats[L.id]; if (s && links[L.id] === L) { s.name = called(name, L.id); post(); } },
  keys(L, round, from, view, ...list) { // what their hands did: the last few steps each time, so a lost message leaves no hole
    if (!L.in || round !== room.rounds || !Number.isInteger(from) || from < 1 || !Number.isFinite(view) || list.length > 24) return;
    for (let i = 0, q = from; i + 1 < list.length; i += 2, q++) {
      const k = list[i], a = list[i + 1]; if (q <= L.got) continue; if (!Number.isInteger(k) || !Number.isFinite(a)) return;
      for (L.got = Math.max(L.got, q - 9); L.got < q - 1;) L.q.push({ q: ++L.got, k: k & 31, a, v: view }); // a hole all the same: they went on as they are now
      L.q.push({ q, k, a, v: view }); L.got = q;
    }
    if (L.q.length > 30) L.q.splice(0, L.q.length - 4);
  },
  bye(L) { hangUp(L); },
};
function hangUp(L) { // gone, by choice or not: their soldier goes too, and the round goes on
  if (links[L.id] === L) {
    links[L.id] = undefined; room.seats[L.id] = undefined; const f = net.round && L.in ? fighter(L.id) : null;
    if (f && !f.dead && !state.ended) { net.tell('left', f.id); vanish(f); }
    if (scene === 'lobby') sfx('swap'); post();
  }
  L.id = -1; L.conn.close();
}
const TOLD = { // what the host can say to a client
  no(L, reason) { notice(...(reason === 'full' ? ['ROOM IS FULL', `${room.code} already has six players.`, 'join'] : ['RELOAD THIS PAGE', 'The host has a different version of the game. Reload, then join again.', 'title'])); },
  room(L, id, code, level, bots, live, list) {
    const was = seated().length; Object.assign(room, { code, level, bots, live, seats: [] }); net.id = id; for (const [i, name, ping] of list) room.seats[i] = { id: i, name, ping };
    if (scene === 'wait') { scene = 'lobby'; sfx('ready'); } else if (scene === 'lobby' && was !== list.length) sfx(list.length > was ? 'crate' : 'swap');
  },
  go(L, crew) { room.live = true; begin(crew); },
  seen(L, ...d) { if (net.mirror) film(...d); },
  did(L, round, n, list) { if (net.mirror && round === book.crew.round) for (const [k, ...d] of list) { const f = HAPPENED[k]; if (f) f(n, ...d); } },
  scores(L, rows, winner) { if (net.mirror) showScores(rows, winner); },
  back() { if (net.round) toLobby(); },
  bye(L, how) { notice('HOST LEFT', how === 'lost' ? 'The connection to the host was lost, so the room is closed.' : 'The host closed the game, so the room is closed.', 'title', 6); },
};
let askAt = 0, asks = 0, redialAt = 0;
net.poll = () => { // once a step, before anything moves
  const now = clock.now(), words = net.host ? HEARD : TOLD;
  for (const [L, [k, ...d]] of inbox.splice(0)) {
    try { if (L.turn === turn && Object.hasOwn(words, k)) words[k](L, ...d); } catch (e) { console.error('online: ' + k, e); }
    if (!net.on) return;
  }
  if (!net.host) { const L = links[0]; if (L && L.up && now - L.heard > tune.online_timeout) TOLD.bye(L, 'lost'); return; }
  for (const L of [...links]) if (L && now - L.heard > tune.online_timeout) hangUp(L);
  if (now - askAt >= 1 || now < askAt) { // a ping a second: how far away each of them is, and proof that both ends are still there
    askAt = now; asks++; for (const L of links) if (L) room.seats[L.id].ping = L.ping ? Math.max(1, Math.round(L.ping)) : 0;
    const all = seated().filter(s => s.id).map(s => [s.id, s.ping]); for (const L of links) if (L) { if (L.asked.size > 9) L.asked.clear(); L.asked.set(asks, now); quick(L, ['ping', asks, all]); }
  }
  if (peer && peer.disconnected && !peer.destroyed && now > redialAt) { redialAt = now + 3; try { peer.reconnect(); } catch (e) { redialAt = now + 6; } } // the room server let go of us: everyone in the room stays, but the code only works while it knows us
};

// ---- A round: what both sides keep ---------------------------------------------------------------
const book = {}; // made new for each round
function begin(crew) {
  Object.assign(book, {
    crew, now: 0,                                                                      // now: the input being played, which decides where a shot strays
    n: 0, say: [], rush: false, past: [],                                              // host: its step, what to tell everyone, where they all were lately
    step: 0, seq: 0, mine: [], film: [], off: null, jit: .7, at: null,                 // client: its step, its inputs the host has not used yet, the host's pictures, and how the two clocks compare
    ex: 0, ey: 0, epx: 0, epy: 0, tail: false,                                         // how far your soldier is drawn from where it is, while a wrong guess is put right
    live: false, fired: [], burst: [], blasts: [], gone: new Set(),                    // your own shots and blasts, shown before the host says so; crates already opened
    watch: -1, rows: [], winner: -1, left: 0,
  });
  net.names = []; for (const c of crew.list) net.names[c.id] = c.name;
  net.round = true; net.menu = false; hideBoxes(); startRound(false, crew); state.duel = crew.list.length < 3; counted = 3; sfx('ready'); scene = 'play'; // two of them is no news when there were never more
}
function start() { // the host's button
  const list = seated().map(s => ({ id: s.id, name: s.name, bot: false })), seed = [...room.code].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0) | 0, 7) + ++room.rounds * 7919;
  if (room.bots) for (let id = 0; id < SEATS; id++) if (!room.seats[id]) list.push({ id, name: ROSTER[id].name, bot: true });
  const at = SPAWN.map((_, i) => i).sort((a, b) => hash(seed, a, 9) - hash(seed, b, 9)); list.forEach((c, i) => { c.at = at[i]; }); // a different corner every round
  const crew = { round: room.rounds, seed, level: room.level, list }; room.live = true;
  for (const L of links) if (L) Object.assign(L, { in: true, q: [], got: 0, ack: 0, keys: 0, aim: 0, lag: 0, idle: 0, still: false, low: 99, extra: 0, tap: { punch: 0, swap: 0 } });
  for (const L of links) if (L) sure(L, ['go', crew]); post(); begin(crew);
}
const playing = () => links.filter(L => L && L.in);
function toLobby() { net.round = net.menu = false; room.live = false; startRound(true); scene = 'lobby'; }
net.play = dt => {
  if (pressed('KeyP') || pressed('Escape')) { net.menu = !net.menu; sfx('ui'); } else if (net.menu) menuKeys();
  if (!net.on || !net.round) return;
  if (!net.menu) { if (pressed('KeyE')) tap.punch = .15; if (pressed('KeyQ')) tap.swap = .15; }
  const me = fighter(ME); if (me && me.dead && !net.menu && (pressed('Mouse0') || pressed('KeyQ'))) book.watch = nextToWatch(book.watch);
  if (net.host) hostStep(dt); else clientStep(dt);
  const c = count(); if (c && c.n !== counted) { counted = c.n; sfx('ready'); }
};
net.watching = () => { // whose fight the camera follows: yours, then whoever got you, then anyone who is left
  const me = fighter(ME); if (!me.dead || state.ended) return me;
  let f = fighter(book.watch); if (!f || f.dead) { const k = fighter(me.killer); f = k && !k.dead ? k : fighter(nextToWatch(-1)); if (f) book.watch = f.id; }
  return f || me;
};
function nextToWatch(from) { const live = state.fighters.filter(f => !f.dead), people = live.filter(f => !bots().has(f.id)), all = [...people, ...live.filter(f => !people.includes(f))], i = all.findIndex(f => f.id === from); return all.length ? all[(i + 1) % all.length].id : -1; }
const bots = () => new Set(book.crew.list.filter(c => c.bot).map(c => c.id));
net.roll = f => hash(net.mirror ? book.now : links[f.id] ? links[f.id].ack : book.n, f.id * 31 + 7, book.crew.seed); // a person's shot strays the same way on both pages, so what you see leave the gun is what flies
function vanish(f) { // they left, and their soldier with them
  const S = state; f.dead = f.left = true; f.hp = 0; f.thrust = false; f.how = 'left'; f.place = S.alive; S.alive = S.fighters.filter(e => !e.dead).length;
  S.feed.push({ a: -1, b: f.id, how: 'left', at: S.t }); if (S.feed.length > 5) S.feed.shift();
  for (let n = 0; n < 14; n++) part({ k: 'steam', x: f.x + vr(-10, 10), y: f.y - vr(4, 48), vx: vr(-90, 90), vy: vr(-120, 20), life: vr(.4, .9), size: vr(6, 10), grow: 18, drag: 3, rot: vr(0, 6) }); sfx('whiff', f.x, f.y);
}

// ---- The host's side: everyone's hands go into the one fight, and what came of it goes out ---------------------
const KEYS = { left: 1, right: 2, up: 4, down: 8, fire: 16, punch: 32, swap: 64 };
const GOALS = ['hunt', 'refuel', 'crate', 'cover', 'flee'];
net.tell = (...e) => { if (net.hosting && !state.attract) book.say.push(e.map(v => typeof v === 'number' ? to3(v) : v)); };
function hostStep(dt) {
  const S = state, k = S.slow > 0 ? tune.slow_scale : 1; S.slow = Math.max(0, S.slow - dt);
  book.n++; snapshot(); for (const L of playing()) theirTurn(L);
  world(dt * k); book.past[book.n % 64] = S.fighters.reduce((all, f) => { all[f.id] = { x: f.x, y: f.y }; return all; }, []);
  stepFx(dt * k); moveCamera(dt);
  const out = playing(), say = book.say.splice(0); if (say.length) for (const L of out) sure(L, ['did', book.crew.round, book.n, say]);
  if (book.rush || book.n % Math.max(1, Math.round(1 / STEP / tune.online_rate)) === 0) { book.rush = false; const p = picture(); for (const L of out) quick(L, ['seen', book.crew.round, book.n, to3(S.t), ...p, L.ack, own(L.id)]); }
  if (S.ended && (S.endWait -= dt) <= 0) finishOnline();

  function own(id) { const f = fighter(id); return f && !f.dead ? OWN.map(k => f[k]) : 0; } // for its own player, to the last digit: guessing ahead from anything rounder drifts
}
const OWN = ['x', 'y', 'vx', 'vy', 'fuel', 'cool', 'punchCool', 'stun', 'drop', 'on', 'floor', 'air'];
// One of their steps for each of ours, and never one they did not take: their page has already played it, so it has to come out the same here.
function theirTurn(L) {
  const f = fighter(L.id);
  if (L.extra > 0 && L.q.length > 1 && book.n % 3 === 0) { L.extra--; nextInput(L); if (!f.dead && state.t >= 0 && !state.ended) { net.hands(f, STEP); stepFighter(f, STEP); } } // catching up, a step at a time
  nextInput(L); L.low = Math.min(L.low, L.q.length);
  if (book.n % 90 === 0) { L.extra = Math.max(0, L.low - 1); L.low = 99; } // more waiting than an uneven line needs is only delay
}
function nextInput(L) {
  const m = L.q.shift(); L.still = !m && ++L.idle <= tune.online_wait / STEP; // late: they hang where they are for a moment
  if (!m) { if (!L.still) L.keys = 0; return; } // later than that: hands off the keys, and they drop like anyone else
  L.ack = m.q; L.keys = m.k; L.aim = m.a; L.idle = 0; L.lag = clamp(book.n - Math.round(m.v), 0, Math.min(60, Math.round(tune.online_rewind / STEP)));
  if (m.k & KEYS.punch) L.tap.punch = .12; if (m.k & KEYS.swap) L.tap.swap = .12;
}
net.still = f => { const L = links[f.id]; return !!L && L.in && L.still && net.hosting; };
net.hands = (f, dt) => { // someone else's hands, as they last said
  const L = links[f.id], i = f.in; if (!L || !L.in) { for (const k in i) i[k] = false; return; }
  for (const k of ['left', 'right', 'up', 'down', 'fire']) i[k] = !!(L.keys & KEYS[k]);
  i.punch = L.tap.punch > 0 && f.punchCool <= 0; if (i.punch) L.tap.punch = 0; i.swap = L.tap.swap > 0; L.tap.swap = 0; L.tap.punch -= dt; f.aim = L.aim;
};
net.past = (f, lag) => { const p = book.past[(book.n - lag + 64) % 64]; return p && book.n > lag && p[f.id] || f; };
net.seen = (f, e) => { const L = links[f.id]; return L && L.lag ? net.past(e, L.lag) : e; }; // where a client saw someone when they swung at them
net.shot = (f, w, x, y, a, s) => {
  if (!net.round || quiet) return; const L = links[f.id];
  if (net.mirror) { book.fired.push({ q: book.now, s }); if (s) Object.assign(s, { tx: x, ty: y, old: 0, bx: 0, bz: 0, q: book.now }); return; }
  if (s && L) { s.q = L.ack; if (w === 'pistol' && L.lag) s.lag = L.lag; } // a bullet is checked against where its shooter saw people; a rocket is slow enough to dodge, so it is not
  book.say.push(['shot', s ? s.id : 0, f.id, w === 'rocket' ? 1 : 0, to1(x), to1(y), to4(a), L ? L.ack : 0]);
};
net.boom = (x, y, by, s) => {
  if (!net.round) return; const L = links[by];
  if (net.mirror) { book.burst.push({ q: s ? s.q : book.now, x, y }); if (s) book.blasts.push({ q: book.seq, x, y }); return; }
  net.tell('boom', s ? s.id : 0, x, y, by, s ? s.q || 0 : L ? L.ack : 0); book.rush = true;
};
function picture() { // the fight as it stands, in as few numbers as will draw it
  const S = state; return [
    S.fighters.filter(f => !f.dead).map(f => { const m = brains[f.id]; return [f.id, to1(f.x), to1(f.y), to1(f.vx), to1(f.vy), to4(f.aim), to1(f.hp), to3(f.fuel), (f.ground ? 1 : 0) | (f.thrust ? 2 : 0) | (f.dry ? 4 : 0) | (f.rocket ? 8 : 0) | (f.weapon === 'rocket' ? 16 : 0) | (f.in.up ? 32 : 0), m ? Math.max(0, GOALS.indexOf(m.goal)) : 0]; }),
    S.crates.map(c => [c.id, to1(c.x), to1(c.y), c.landed ? 1 : 0])];
}
function finishOnline() {
  const S = state, order = [...S.fighters].sort((a, b) => (a.dead ? a.place : 0) - (b.dead ? b.place : 0) || b.kills - a.kills); if (S.winner >= 0) order.sort((a, b) => (b.id === S.winner) - (a.id === S.winner));
  const rows = order.map((f, i) => [f.id, i + 1, f.kills, f.shots > 0 ? Math.round(clamp(f.hits / f.shots, 0, 1) * 100) : 0, to1(f.best), isBot(f.id) ? 1 : 0, f.left ? 1 : 0]);
  for (const L of playing()) sure(L, ['scores', rows, S.winner]); showScores(rows, S.winner);
}
function showScores(rows, winner) { book.rows = rows; book.winner = winner; book.left = tune.online_scores; net.menu = false; state.shown = 0; scene = 'scores'; sfx(winner === ME ? 'win' : 'lose'); }
function backToLobby() { for (const L of links) if (L) { L.in = false; sure(L, ['back']); } toLobby(); post(); }

// ---- The client's side: your own soldier runs ahead on your own keys, and the rest follows the host's pictures ------------
const LOOKS = ['recoil', 'punch', 'flash', 'squash', 'stride']; // how a body looks, which going over old moves must not touch
function clientStep(dt) {
  const S = state, b = book, k = S.slow > 0 ? tune.slow_scale : 1, me = fighter(ME), mine = me && !me.dead && !S.ended;
  S.slow = Math.max(0, S.slow - dt); b.step++; S.tick++; S.t += dt * k; snapshot();
  const fadeBy = Math.exp(-dt * tune.online_mend); b.epx = b.ex; b.epy = b.ey; b.ex *= fadeBy; b.ey *= fadeBy;
  if (!b.live && S.t >= 0) { b.live = true; banner('BURN!', '#ffb042'); sfx('go'); }
  if (S.t >= 0) arena();

  // your hands: sent to the host, and played here at once
  let keys = 0; if (me && !me.dead && S.t >= 0) { drive(me, dt); me.aim = to4(me.aim); for (const i in KEYS) if (me.in[i]) keys |= KEYS[i]; }
  b.now = ++b.seq; b.mine.push({ q: b.seq, k: keys, a: me ? me.aim : 0 }); if (b.mine.length > 240) b.mine.shift();
  const sent = b.mine.slice(-8); if (links[0]) quick(links[0], ['keys', b.crew.round, sent[0].q, to1(b.at || 0), ...sent.flatMap(m => [m.k, m.a])]);
  if (mine && S.t >= 0) stepFighter(me, dt);

  // everyone else: between two of the host's pictures, a moment ago
  if (b.film.length) {
    const wait_ = Math.max(tune.online_delay / STEP, 60 / tune.online_rate + 1 + b.jit * 2), want = b.step + b.off - wait_;
    b.at = b.at === null || Math.abs(want - b.at) > 25 ? want : b.at + 1 + clamp((want - b.at - 1) * .1, -.4, .4);
    follow(dt * k, mine);
  }
  fly(dt * k); stepFx(dt * k); shift(1); moveCamera(dt); shift(-1);
}
function shift(s) { const me = fighter(ME), b = book; if (net.mirror && me) { me.x += b.ex * s; me.y += b.ey * s; me.px += b.epx * s; me.py += b.epy * s; } } // your soldier as it is drawn, and back
function mineAt(list, q) { // which of your own shots does the host mean? The one from the same input, or the nearest, when a step went missing on the way
  let best = -1; list.forEach((e, i) => { if (Math.abs(e.q - q) < 10 && (best < 0 || Math.abs(e.q - q) < Math.abs(list[best].q - q))) best = i; }); return best < 0 ? null : list.splice(best, 1)[0];
}
function film(round, n, t, who, boxes, ack, own) { // a picture of the fight came in
  const b = book, all = b.film, newest = all[all.length - 1]; if (round !== b.crew.round || (newest && n <= newest.n)) return; // a late one is worth nothing
  const p = { n, who: [], boxes }; for (const [id, x, y, vx, vy, aim, hp, fuel, bits, goal] of who) p.who[id] = { x, y, vx, vy, aim, hp, fuel, bits, goal };
  all.push(p); if (all.length > 40) all.shift();
  const late = b.off === null ? 0 : b.off - (n - b.step); // in steps: how much later than usual
  if (b.off === null || Math.abs(late) > 40) b.off = n - b.step; else { b.off -= late * (late < 0 ? .3 : .02); b.jit += (Math.abs(late) - b.jit) * .04; }
  const me = fighter(ME), f = p.who[ME]; for (const g of state.fighters) if (p.who[g.id] && n >= (g.hpAt || 0)) g.hp = p.who[g.id].hp;
  while (b.mine.length && b.mine[0].q <= ack) b.mine.shift(); while (b.blasts.length && b.blasts[0].q <= ack) b.blasts.shift();
  for (const l of [b.fired, b.burst]) while (l.length && l[0].q < ack - 240) l.shift(); // the host never fired these
  if (state.ended) return;
  const now = t + b.mine.length * STEP, off = now - state.t; state.t = Math.abs(off) > .5 ? now : state.t + clamp(off, -.01, .01); // your clock runs ahead by the trip there, so what you do now lands on time
  if (me && !me.dead && f && own) correct(me, f, own, t);
}
function correct(me, f, own, t) { // your soldier goes back to where the host has it, and then through every move the host has not seen yet
  const b = book, x = me.x, y = me.y, looks = LOOKS.map(k => me[k]), hands = { ...me.in }, aim = me.aim; let at = t, j = 0;
  OWN.forEach((k, i) => { me[k] = own[i]; }); me.in = { ...hands };
  Object.assign(me, { ground: !!(f.bits & 1), dry: !!(f.bits & 4), rocket: !!(f.bits & 8), weapon: f.bits & 16 ? 'rocket' : 'pistol' });
  quiet = true;
  for (const m of b.mine) {
    at += STEP; if (at < 0) continue; for (const k in KEYS) me.in[k] = !!(m.k & KEYS[k]);
    me.aim = m.a; b.now = m.q; stepFighter(me, STEP); for (; j < b.blasts.length && b.blasts[j].q <= m.q; j++) explode(b.blasts[j].x, b.blasts[j].y, ME, b.blasts[j]);
  }
  quiet = false; b.now = b.seq; me.in = hands; me.aim = aim; LOOKS.forEach((k, i) => { me[k] = looks[i]; });
  b.ex += x - me.x; b.ey += y - me.y; if (Math.hypot(b.ex, b.ey) > 220) b.ex = b.ey = 0; // it is drawn where it was, and slides over
}
function follow(dt, mine) {
  const S = state, b = book, all = b.film; let i = all.length - 1; while (i > 0 && all[i].n > b.at) i--;
  const p = all[i], q = all[i + 1] || p, k = q === p ? 0 : clamp((b.at - p.n) / (q.n - p.n), 0, 1), on = q === p ? clamp(b.at - p.n, 0, 6) * STEP : 0; // on: nothing newer has come, so they carry on for a moment
  for (const f of S.fighters) {
    const u = p.who[f.id] || q.who[f.id], v = q.who[f.id] || u; if (f.dead || !v || (f.id === ME && mine)) continue;
    const near = k > .5 ? v : u, ground = !!(near.bits & 1), flew = !f.ground, speed = f.vy, x = lerp(u.x, v.x, k) + v.vx * on, y = lerp(u.y, v.y, k) + (ground ? 0 : v.vy * on);
    if (f.id === ME && !b.tail) { b.tail = true; b.ex += f.x - x; b.ey += f.y - y; f.px = x; f.py = y; } // the round is over: your own soldier joins the rest
    for (const c of ['cool', 'punch', 'flash', 'stun']) f[c] = Math.max(0, f[c] - dt); f.recoil = Math.max(0, f.recoil - dt * 9);
    f.x = x; f.y = y; f.vx = lerp(u.vx, v.vx, k); f.vy = lerp(u.vy, v.vy, k); f.aim = wrap(u.aim + wrap(v.aim - u.aim) * k); f.fuel = lerp(u.fuel, v.fuel, k);
    if (Math.abs(Math.cos(f.aim)) > .06) f.face = Math.cos(f.aim) > 0 ? 1 : -1;
    f.ground = ground; f.thrust = !!(near.bits & 2); f.dry = !!(near.bits & 4); f.rocket = !!(near.bits & 8); f.weapon = near.bits & 16 ? 'rocket' : 'pistol';
    const goal = GOALS[near.goal]; if (!f.mind || f.mind.goal !== goal) f.mind = { goal, since: S.t };
    // the same puffs and sounds the fight makes for you
    if (ground) { if (flew && speed > 260) touchDown(f, speed); f.stride += Math.abs(f.vx) * dt / 15; if (f.fuel < tune.tank) sip(f, dt); } else if (!flew && f.thrust) liftOff(f);
    if (f.thrust) trail(f.x - f.face * 11, f.y - 15, f.fuel / tune.tank, f.vx, f.vy, dt); else if (f.dry && !ground && near.bits & 32) sputter(f, dt);
  }
  for (const [id, x, y, landed] of q.boxes) {
    if (b.gone.has(id)) continue; let c = S.crates.find(o => o.id === id); const old = p.boxes.find(o => o[0] === id), at = old ? lerp(old[2], y, k) : y;
    if (!c) { S.crates.push(c = { id, x, y: at, px: x, py: at, vy: 0, landed: !!landed, torn: !!landed }); sfx('crate'); }
    c.y = at; if (landed && !c.landed && (k > .5 || !old)) { c.y = y; c.landed = c.torn = true; thud(c); } else if (!landed) c.landed = false;
  }
  S.crates = S.crates.filter(c => q.boxes.some(o => o[0] === c.id));
}
function fly(dt) { // shots: yours from the moment you fire, everyone else's from the moment the host says so
  const S = state, keep = [];
  for (const s of S.shots) {
    const nx = s.tx + s.vx * dt, ny = s.ty + s.vy * dt, rocket = s.kind === 'rocket', mine = s.by === ME, wall = trace(s.tx, s.ty, nx, ny); s.life -= dt; s.old += dt;
    if (mine && !rocket && S.fighters.some(f => { if (f.dead || f.id === ME) return false; const k = crosses(s.tx, s.ty, nx, ny, f, 2); return k >= 0 && k <= (wall ? wall.k : 2); })) continue; // it looks like a hit: the host has the last word, and the sparks
    if (wall && !rocket) { const n = Math.hypot(s.vx, s.vy); graze(wall.x, wall.y, s.vx / n, s.vy / n); continue; }
    if (wall && mine) { explode(wall.x, wall.y, ME, s); continue; }
    if (wall) { s.x = s.tx = wall.x; s.y = s.ty = wall.y; s.vx = s.vy = .001; if ((s.held = (s.held || 0) + dt) < .3) keep.push(s); continue; } // someone else's rocket waits for the host to set it off
    if (s.life <= 0) { if (rocket && mine) explode(nx, ny, ME, s); continue; }
    const z = Math.max(0, 1 - s.old / .13); s.tx = nx; s.ty = ny; s.x = nx + s.bx * z; s.y = ny + s.bz * z; keep.push(s); if (rocket) fumes(s); // it leaves the gun you see, and is on its true line a moment later
  }
  S.shots = keep;
}
const HAPPENED = { // each thing the host saw happen, shown here by the same code that shows it there. n: the host's step
  shot(n, id, by, big, x, y, a, q) {
    const S = state, f = fighter(by), w = big ? 'rocket' : 'pistol', dx = Math.cos(a), dy = Math.sin(a), v = tune[w + '_speed']; if (!f) return;
    const own = by === ME ? mineAt(book.fired, q) : null; if (own) { if (own.s) own.s.host = id; return; } // you saw this one leave already
    if (!f.dead) { f.recoil = 1; f.cool = 1 / tune[w + '_rate']; if (by !== ME) f.weapon = w; muzzle(f, w, a); } sfx(w, x, y); if (big && by === ME) shake(.16);
    if (!id) { if (!big) graze(x, y, dx, dy); return; }
    const late = clamp(book.step + book.off - n, 0, 10) * STEP, s = { id: S.nextId++, host: id, kind: w, x, y, px: x, py: y, tx: x, ty: y, vx: dx * v, vy: dy * v, by, look: f.look, life: big ? 2.4 : .8, old: 0, bx: f.x + dx * MUZZLE[w] - x, bz: f.y - CHEST + dy * MUZZLE[w] - y };
    if (Math.hypot(s.bx, s.bz) > 120) s.bx = s.bz = 0; s.x = s.px = x + s.bx; s.y = s.py = y + s.bz; const rest = S.shots; S.shots = [s]; if (late > 0) fly(late); S.shots = rest.concat(S.shots);
  },
  hit(n, id, who, x, y, dx, dy, by) { const f = fighter(who); state.shots = state.shots.filter(s => s.host !== id); if (f) struck(f, x, y, dx, dy, by); },
  hurt(n, who, dmg, by, how, hp) { const f = fighter(who); if (!f || f.dead) return; f.hp = hp; f.hpAt = n; ouch(f, dmg, by); if (by === ME && who !== ME && how === 'rocket') { state.mark = .16; sfx('hit'); } },
  boom(n, id, x, y, by, q) { state.shots = state.shots.filter(s => !id || s.host !== id); const own = by === ME ? mineAt(book.burst, q) : null; if (!own || Math.hypot(own.x - x, own.y - y) > 60) bang(x, y); },
  punch(n, by, landed) { const f = fighter(by); if (!f || f.dead || by === ME) return; f.punch = .16; sfx(landed ? 'punch' : 'whiff', f.x, f.y - CHEST); if (landed) part({ k: 'flash', x: f.x + Math.cos(f.aim) * 32, y: f.y - CHEST + Math.sin(f.aim) * 32, life: .1, size: 26, rot: vr(0, 6), c: PAPER }); },
  kill(n, who, by, how, vx, vy, fuel) { // fuel: what was in the tank of whoever did it, before a third of one was added
    const f = fighter(who), k = fighter(by); if (!f || f.dead) return; if (who === ME) { shift(1); book.ex = book.ey = book.epx = book.epy = 0; }
    f.vx = vx; f.vy = vy; if (k) k.fuel = fuel; fallen(f, by, how); lastTwo();
  },
  crumble(n, fallenSteps, next, list) { const S = state; S.crumbled = fallenSteps; S.nextAt = next; for (let i = 0; i + 1 < list.length; i += 2) S.loose.push({ c: list[i], at: list[i + 1] }); quake(); },
  crate(n, id, who, heals) { const f = fighter(who), c = state.crates.find(o => o.id === id); book.gone.add(id); state.crates = state.crates.filter(o => o.id !== id); if (!f) return; if (!heals) { f.rocket = true; f.weapon = 'rocket'; } unpack(c || { x: f.x, y: f.y }, f, heals); },
  end(n, winner) { curtain(fighter(winner) || null); },
  left(n, who) { const f = fighter(who); if (f && !f.dead) { vanish(f); lastTwo(); } },
};
function lastTwo() { if (state.alive === 2 && !state.duel && !state.ended) { state.duel = true; banner('LAST TWO', '#ffe25a'); } }

// ---- The two boxes you type in: real ones, so any keyboard, selecting and pasting all work --------------------------
const nameBox = document.createElement('input'), codeBox = document.createElement('input');
for (const [b, what] of [[nameBox, 'Your name'], [codeBox, 'Code']]) { b.type = 'text'; b.autocomplete = 'off'; b.spellcheck = false; b.placeholder = what; b.setAttribute('aria-label', b === nameBox ? 'Your name' : 'Room code'); document.body.append(b); }
nameBox.maxLength = 12; nameBox.value = myName; codeBox.style.letterSpacing = '.18em';
nameBox.addEventListener('input', () => {
  myName = tidyName(nameBox.value); try { localStorage.setItem('overburn.name', myName.trim()); } catch (e) { myName = tidyName(nameBox.value); } // no storage here: it lasts until the page closes
  if (net.host && room.seats[0]) { room.seats[0].name = called(myName, 0); post(); } else if (net.on) sure(links[0], ['name', myName]);
});
codeBox.addEventListener('input', () => { const c = tidyCode(codeBox.value); if (c !== codeBox.value) codeBox.value = c; });
net.typing = e => { // keys typed into a box are letters, not controls
  if (e.target !== nameBox && e.target !== codeBox) return false;
  if (e.repeat && e.key.length === 1) e.preventDefault(); // the J that opened this screen, still held down
  if ((e.key === 'Enter' || e.key === 'Escape') && !e.repeat) { e.target.blur(); if (scene === 'join') hit.add(e.key); } return true;
};
function putBox(b, r, size) { // over the canvas, at a place given in the game's own units
  const c = canvas.getBoundingClientRect(), k = c.width / W, css = `display:block;left:${(c.left + r[0] * k).toFixed(1)}px;top:${(c.top + r[1] * k).toFixed(1)}px;width:${(r[2] * k).toFixed(1)}px;height:${(r[3] * k).toFixed(1)}px;font-size:${(size * k).toFixed(1)}px;border-width:${(4 * k).toFixed(1)}px;border-radius:${(12 * k).toFixed(1)}px;`;
  if (b.was !== css) { b.was = css; const gap = b.style.letterSpacing; b.style.cssText = css; b.style.letterSpacing = gap; }
}
function hideBoxes() { for (const b of [nameBox, codeBox]) { if (b.was) { b.was = ''; b.style.display = 'none'; b.blur(); } } }

// ---- The screens --------------------------------------------------------------------------------
const SPOT = {
  code: [440, 262, 400, 88], name: [470, 402, 340, 54], enter: [430, 512, 250, 64], back: [700, 512, 150, 64], cancel: [540, 452, 200, 60], ok: [500, 432, 280, 64],
  copy: [1000, 70, 216, 58], bots: [64, 486, 150, 56], nobody: [226, 486, 150, 56], easy: [436, 486, 112, 56], normal: [560, 486, 132, 56], hard: [704, 486, 112, 56], start: [858, 450, 382, 88], leave: [858, 556, 382, 56],
  lobby: [490, 632, 300, 62], resume: [490, 290, 300, 60], fx: [490, 366, 300, 60], quit: [490, 442, 300, 60],
};
const card = i => [40 + i * 202, 164, 190, 256], fit_ = (s, size, max) => Math.min(size, size * max / Math.max(1, widthOf(s, size))); // a line of text, or a heading, never wider than there is room for
const headline = (s, size) => { const at = places(s, 0, size); return Math.min(size, size * 1180 / (at[at.length - 1] - at[0] + size)); };
let copied = 0, screen = { head: '', line: '', next: 'title', left: 0 };
function wait(head, line) { hideBoxes(); if (!state.attract) startRound(true); screen = { head, line, next: 'title', left: 0 }; scene = 'wait'; }
function notice(head, line, next = 'title', left = 0) { net.leave(); hideBoxes(); if (!state.attract) startRound(true); screen = { head, line, next, left }; scene = 'notice'; sfx('lose'); }
function behind(dt) { snapshot(); world(dt); stepFx(dt); moveCamera(dt); if (state.ended && (state.endWait -= dt) <= 0) startRound(true); } // bots fight behind every one of these screens
function dim(k) { drawWorld(); ctx.fillStyle = `rgba(23,18,43,${k})`; ctx.fillRect(0, 0, W, H); if (!low) cinders(20, '#ff8a3a', '#ffd35a'); }
function away(to) { hideBoxes(); if (net.on) net.leave(); if (to === 'join') scene = 'join'; else toTitle(); }
async function copyLink() { // inside the click itself: some browsers allow it nowhere else
  const s = linkFor(room.code) || room.code; let ok = true;
  try { await navigator.clipboard.writeText(s); } catch (e) { const t = document.createElement('textarea'); t.value = s; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
  copied = ok ? 2.2 : -2.2;
}
addEventListener('click', () => { if (scene === 'lobby' && inside(SPOT.copy)) copyLink(); });
addEventListener('keydown', e => { if (scene === 'lobby' && e.code === 'KeyC' && !e.repeat && !e.metaKey && !e.ctrlKey && e.target !== nameBox) copyLink(); });

function toggle(r, s, key, on, mine) { // one of a few choices, lit when it is the one
  const hot = mine && inside(r); panel(r[0], r[1], r[2], r[3], on ? 'rgba(74,54,128,.97)' : hot ? 'rgba(66,53,112,.94)' : 'rgba(23,18,43,.55)', on ? '#ffb042' : INK, on ? 4 : 3, 12);
  const w = widthOf(s, 19), k = mine ? Math.max(30, widthOf(key, 16) + 16) + 9 : 0, x = r[0] + (r[2] - w - k) / 2; text(s, x, r[1] + r[3] / 2 + 1, 19, on ? '#fff' : '#b9abd9', 'left'); if (mine) keycap(key, x + w + 9, r[1] + r[3] / 2);
}
const KEYCARD = [[['A', 'D'], 'Move'], [['W'], 'Fly'], [['Mouse'], 'Aim'], [['Click'], 'Shoot'], [['Q'], 'Swap weapon'], [['E'], 'Punch'], [['S'], 'Drop down'], [['M'], 'Mute']];
function menuKeys() {
  if (pressed('Enter') || clicked(SPOT.resume)) { net.menu = false; hit.delete('Mouse0'); down.delete('Mouse0'); }
  else if (pressed('KeyL') || clicked(SPOT.fx)) { setLow(!low); sfx('ui'); } else if (pressed('KeyT') || clicked(SPOT.quit)) { sfx('ui'); away('title'); }
}
net.draw = () => {
  shift(1); drawWorld(); nameTags(); drawHud(); shift(-1); drawBanner(); pings();
  const S = state, me = fighter(ME), f = me.dead && !S.ended ? net.watching() : null, L = links[0];
  if (f && f !== me) { label('You are out', W / 2, H - 176, 24, '#ff9a8a'); label(`Watching ${nameOf(f)}. Click for the next one`, W / 2, H - 144, 18, PAPER); }
  if (!net.host && L && clock.now() - L.heard > 1.2) label('Waiting for the host', W / 2, 150, 22, '#ffe25a');
  if (!net.menu) return;
  ctx.fillStyle = 'rgba(23,18,43,.62)'; ctx.fillRect(0, 0, W, H); slam('THE FIGHT GOES ON', W / 2, 206, 52, '#fff', 1, { deep: '#5a4c9f', shine: true });
  button(SPOT.resume, 'Back to it', 'P', true); button(SPOT.fx, lowWords(), 'L', false); button(SPOT.quit, net.host ? 'Close the room' : 'Leave', 'T', false);
  text(net.host ? 'You are the host, so closing the room ends the game for everyone.' : 'Nobody can pause an online round. Leaving takes your soldier out of it.', W / 2, 536, 18, '#d6cbef');
};
function nameTags() { // over everyone's head but yours, and the bots'
  const people = new Set(book.crew.list.filter(c => !c.bot).map(c => c.id));
  for (const f of state.fighters) if (!f.dead && f.id !== ME && people.has(f.id)) { const p = toScreen(lerp(f.px, f.x, ALPHA), lerp(f.py, f.y, ALPHA)); if (p.x > -60 && p.x < W + 60 && p.y > 60 && p.y < H + 60) label(net.names[f.id], p.x, p.y - (f.hp < tune.health ? 102 : 92) * view.z, 15, ROSTER[f.look].color); }
}
const pingColor = ms => !ms ? '#c9bde6' : ms < 90 ? '#7dff9a' : ms < 180 ? '#ffe25a' : '#ff8a70';
function pings() { // how far each client is from the host, there and back
  const list = seated().filter(s => s.id && book.crew.list.some(c => c.id === s.id && !c.bot)).sort((a, b) => (b.id === ME) - (a.id === ME)); if (!list.length) return;
  const words = list.map(s => s.ping ? `${s.ping} ms` : '...'), wide_ = words.map(s => widthOf(s, 15) + 36), w = wide_.reduce((a, v) => a + v, 14); let x = 16;
  box(x, 80, w, 28, 14); ctx.fillStyle = 'rgba(33,25,62,.82)'; ctx.fill(); x += 20;
  list.forEach((s, i) => { face(s.id, x, 95, .44, false); text(words[i], x + 13, 95, 15, pingColor(s.ping), 'left'); x += wide_[i]; });
}
function figure(id, x, y, z, o = {}) { ctx.save(); ctx.translate(x, y); ctx.scale(z, z); soldier({ look: id, x: 0, y: 0, face: 1, aim: -.12, vx: 0, vy: 0, ground: true, dry: false, fuel: 1, weapon: 'pistol', punch: 0, flash: 0, t: fxT + id * .7, ready: true, blink: (fxT + id * .9) % 3 < .1, ...o }); ctx.restore(); }

net.scenes = {
  join: { // a code to type, and a name
    update(dt) {
      behind(dt); putBox(codeBox, SPOT.code, 52); putBox(nameBox, SPOT.name, 26); if (sceneT < .05 && document.activeElement !== codeBox) codeBox.focus();
      if (pressed('Escape') || clicked(SPOT.back)) { sfx('ui'); away('title'); } else if (pressed('Enter') || clicked(SPOT.enter)) { sfx('ui'); net.join(codeBox.value); }
    },
    draw() {
      dim(.66); slam('JOIN A GAME', W / 2, 128, 66, '#fff', sceneT, { deep: '#5a4c9f', shine: true }); panel(380, 206, 520, 286, 'rgba(44,35,82,.96)', INK, 5, 18);
      text('Room code', W / 2, 236, 19, PAPER); text('Your name', W / 2, 380, 19, PAPER); button(SPOT.enter, 'Join', 'Enter', true); button(SPOT.back, 'Back', 'Esc', false);
      text('Ask whoever is hosting for the code, or open the link they send you.', W / 2, 616, 18, '#d6cbef');
    },
  },
  wait: {
    update(dt) { behind(dt); if (pressed('Escape') || clicked(SPOT.cancel)) { sfx('ui'); away('title'); } },
    draw() {
      dim(.66); slam(screen.head, W / 2, 190, headline(screen.head, 60), '#fff', sceneT, { deep: '#5a4c9f', shine: true }); hover({ look: Math.floor(fxT / 2) % 6, face: 1, aim: .1, fuel: .5 + .45 * Math.sin(fxT * 1.4) }, W / 2, 380, 1.7, fxT);
      text(screen.line + '.'.repeat(1 + Math.floor(fxT * 2.5) % 3), W / 2, 254, 20, PAPER); button(SPOT.cancel, 'Cancel', 'Esc', false);
    },
  },
  notice: { // one thing to know, then on
    update(dt) {
      behind(dt); const s = screen, over_ = s.left > 0 && (s.left -= dt) <= 0; if (sceneT < .3) return;
      if (over_ || pressed('Escape') || (s.next === 'title' && (pressed('Enter') || clicked(SPOT.ok)))) { sfx('ui'); away('title'); } else if (pressed('Enter') || clicked(SPOT.ok)) { sfx('ui'); away(s.next); }
    },
    draw() {
      const s = screen; dim(.72); slam(s.head, W / 2, 250, headline(s.head, 68), '#fff', sceneT, { deep: '#9c2433', shine: true }); text(s.line, W / 2, 336, fit_(s.line, 21, 1200), PAPER);
      if (s.left > 0) text(`Back to the title in ${Math.ceil(s.left)}`, W / 2, 380, 18, '#d6cbef'); button(SPOT.ok, s.next === 'join' ? 'Try again' : 'Title', 'Enter', true);
    },
  },
  lobby: {
    update(dt) {
      behind(dt); if (copied) copied = Math.abs(copied) <= dt ? 0 : copied - Math.sign(copied) * dt; const c = card(net.id); putBox(nameBox, [c[0] + 12, c[1] + 174, c[2] - 24, 40], 19);
      if (pressed('KeyT') || clicked(SPOT.leave)) { sfx('ui'); away('title'); return; } if (pressed('KeyL')) { setLow(!low); sfx('ui'); } if (!net.host) return;
      const was = room.level + room.bots; if (pressed('KeyB')) room.bots = !room.bots; if (clicked(SPOT.bots)) room.bots = true; if (clicked(SPOT.nobody)) room.bots = false;
      LEVELS.forEach((l, i) => { if (pressed('Digit' + (i + 1)) || clicked(SPOT[l])) room.level = l; }); if (was !== room.level + room.bots) { sfx('ui'); post(); }
      if ((pressed('Enter') || clicked(SPOT.start)) && (room.bots || seated().length > 1)) start();
    },
    draw() {
      const people = seated(), url = linkFor(room.code), host = room.seats[0]; dim(.6);
      panel(40, 22, 1200, 122, 'rgba(44,35,82,.96)', INK, 5, 18); text('Room code', 66, 50, 18, PAPER, 'left'); letter(room.code, 68, 102, 54, '#ffe25a', { align: 'left', shine: true });
      const how = url ? 'Send this link to your friends, or tell them the code' : 'Tell your friends the code. A link needs the game to be on a web address, not opened as a file'; text(how, 420, 50, fit_(how, 18, 796), PAPER, 'left');
      box(420, 74, 566, 50, 12); ctx.fillStyle = 'rgba(23,18,43,.7)'; ctx.fill(); const s = url || room.code; text(s, 438, 100, fit_(s, 19, 530), '#7ad9ff', 'left');
      button(SPOT.copy, copied > 0 ? 'Copied' : copied < 0 ? 'Not allowed' : url ? 'Copy link' : 'Copy code', 'C', false);
      for (let i = 0; i < SEATS; i++) {
        const [x, y, w, h] = card(i), p = room.seats[i], you = p && i === net.id, bot = !p && room.bots && i > 0, m = x + w / 2; panel(x, y, w, h, you ? 'rgba(62,46,110,.97)' : 'rgba(33,25,62,.88)', you ? ROSTER[i].color : INK, you ? 5 : 4, 16);
        if (p || bot) { ctx.save(); if (bot) ctx.globalAlpha = .45; else bloom(() => glow(m, y + 92, 92, ROSTER[i].color, .22)); limb([m - 46, y + 156, m + 46, y + 156], 7, INK); limb([m - 46, y + 156, m + 46, y + 156], 3, '#7fe6c6'); figure(i, m, y + 154, 1.95, { rim: you }); ctx.restore(); }
        if (p && !you) text(p.name, m, y + 194, fit_(p.name, 20, w - 20), ROSTER[i].color); else if (!p) text(bot ? ROSTER[i].name : 'Open', m, y + 194, 19, bot ? '#b9abd9' : '#8f80b8');
        text(!p ? bot ? 'Bot' : 'Waiting for someone' : i === 0 ? you ? 'You are the host' : 'Host' : (you ? 'You' : 'Player') + (p.ping ? `, ${p.ping} ms` : ''), m, y + 234, 15, !p ? '#8f80b8' : PAPER);
      }
      panel(40, 440, 800, 172, 'rgba(33,25,62,.88)'); text('Empty slots', 64, 464, 17, PAPER, 'left'); text('Bot difficulty', 436, 464, 17, PAPER, 'left');
      toggle(SPOT.bots, 'Bots', 'B', room.bots, net.host); toggle(SPOT.nobody, 'Nobody', 'B', !room.bots, net.host); ctx.save(); if (!room.bots) ctx.globalAlpha = .4; ['Easy', 'Normal', 'Hard'].forEach((l, i) => toggle(SPOT[LEVELS[i]], l, String(i + 1), room.level === LEVELS[i], net.host)); ctx.restore();
      const n = people.length, b = room.bots ? SEATS - n : 0; text(`${n} ${n === 1 ? 'player' : 'players'}${b ? ` and ${b} ${b === 1 ? 'bot' : 'bots'}` : ''} in the next round`, 64, 578, 18, '#c9ffd6', 'left');
      if (net.host) { if (n > 1 || b) { bloom(() => glow(SPOT.start[0] + 191, SPOT.start[1] + 44, 250, '#ff9a3a', .24 + .1 * Math.sin(fxT * 4))); button(SPOT.start, 'Start', 'Enter', true); } else { panel(...SPOT.start, 'rgba(33,25,62,.88)'); text('Needs one more player, or bots', 1049, 494, 19, PAPER); } }
      else { panel(...SPOT.start, 'rgba(33,25,62,.88)'); text(room.live ? 'A round is on. You are in the next one' : `Waiting for ${host ? host.name : 'the host'} to start`, 1049, 494, fit_(room.live ? 'A round is on. You are in the next one' : `Waiting for ${host ? host.name : 'the host'} to start`, 19, 350), room.live ? '#ffe25a' : PAPER); }
      button(SPOT.leave, net.host ? 'Close the room' : 'Leave', 'T', false);
      const rule = `Flying and shooting burn the same fuel, and only standing refills it. A kill gives you ${tune.kill_fuel}% back. Be the last one standing, or the last to fall.`; panel(40, 626, 1200, 84, 'rgba(33,25,62,.88)'); text(rule, W / 2, 650, fit_(rule, 17, 1150), '#c9ffd6');
      flow([...KEYCARD, [['L'], lowWords()]], 685, 60, 1220);
    },
  },
  scores: { // everyone who was in it, and then back to the lobby together
    update(dt) { state.shown += dt; snapshot(); book.left -= dt; if (net.host && (book.left <= 0 || (state.shown > .6 && (pressed('Enter') || clicked(SPOT.lobby))))) backToLobby(); else if (pressed('KeyT')) { sfx('ui'); away('title'); } },
    draw() {
      const t = state.shown, won = book.winner === ME, w = fighter(book.winner), rows = book.rows; dim(.72 * ease(t * 3)); if (won) bloom(() => glow(W / 2, 90, 460, '#ffb042', .34));
      slam(won ? 'LAST ONE STANDING' : 'ROUND OVER', W / 2, 74, won ? 52 : 58, won ? FIRE(0) : '#fff', t, { deep: won ? '#9c2433' : '#5a4c9f', shine: true });
      const say_ = won ? 'Nobody else is left up there.' : w ? `${net.names[w.id]} is the last one standing.` : 'The bots outlasted everyone.'; ctx.globalAlpha = clamp((t - .3) * 4, 0, 1); text(say_, W / 2, 148, 21, w && !won ? ROSTER[w.look].color : PAPER);
      const x = 130, y = 174, h = 58 + rows.length * 62; panel(x, y, 1020, h, 'rgba(44,35,82,.96)', INK, 5, 18); for (const [s, a] of [['Kills', 640], ['Accuracy', 800], ['Longest airborne', 1010]]) text(s, a, y + 28, 17, '#c9bde6'); text('Player', 268, y + 28, 17, '#c9bde6', 'left');
      rows.forEach(([id, place, kills, sharp, air, bot, left], i) => {
        const u = clamp((t - .35 - i * .1) / .5, 0, 1), q = y + 76 + i * 62, k = 1 - Math.pow(1 - u, 3), c = ROSTER[id].color; if (u <= 0) return; ctx.save(); ctx.globalAlpha = u; ctx.translate((1 - k) * 60, 0);
        if (id === ME) { box(x + 12, q - 28, 996, 56, 14); ctx.fillStyle = 'rgba(122,217,255,.16)'; ctx.fill(); } letter(String(place), 176, q, 26, place === 1 ? '#ffe25a' : PAPER); face(id, 232, q + 2, 1.05, left);
        text(net.names[id], 268, q + 1, fit_(net.names[id], 22, 230), c, 'left'); const r = 268 + Math.min(230, widthOf(net.names[id], 22)) + 12; if (id === ME || bot || left) text(id === ME ? 'You' : left ? 'Left' : 'Bot', r, q + 2, 16, '#c9bde6', 'left');
        letter(String(Math.round(kills * k)), 640, q, 28, '#ffe25a'); letter(`${Math.round(sharp * k)}%`, 800, q, 24, sharp > 50 ? '#7dff9a' : sharp > 25 ? '#ffe25a' : '#ff9a6a'); letter((air * k).toFixed(1), 990, q, 24, '#7ad9ff'); text('s', 1034, q + 5, 17, '#c9bde6', 'left'); ctx.restore();
      });
      ctx.globalAlpha = 1; const left = Math.max(0, Math.ceil(book.left)); if (net.host) button(SPOT.lobby, `Lobby, ${left}`, 'Enter', true); else text(`Back to the lobby in ${left}`, W / 2, 662, 20, PAPER); if (won) confetti(t);
    },
  },
};
