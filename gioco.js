// Regole del gioco. Nessuna dipendenza: qui c'è tutto quello che decide chi vince.
const { randomInt, randomBytes } = require('crypto');
const PAROLE = require('./parole');

const rooms = new Map();
const ONLINE_MS = 12000, HOST_MS = 90000, IDLE_MS = 6 * 3600e3;
const err = m => { const e = new Error(m); e.user = true; throw e; };
const pick = a => a[randomInt(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const norm = s => clean(s, 60).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/^(il|lo|la|i|gli|le|un|uno|una)\s+|^(l|un)['’]\s*/, '').replace(/[^a-z0-9]/g, '');

function dist(a, b) {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
    p = c;
  }
  return p[b.length];
}
// Accetta accenti, articoli e un errore di battitura, ma non un'altra parola dell'elenco.
function guessOk(guess, word, others) {
  const g = norm(guess), w = norm(word);
  if (g === w) return true;
  return w.length >= 5 && dist(g, w) === 1 && !others.some(o => norm(o) === g);
}

const DEFAULTS = { mode: 'voce', giri: 1, guess: false, hint: false, multi: false, nImp: 2, timer: false, secs: 45, cats: Object.keys(PAROLE), custom: [], useCustom: false };
function cleanSettings(s, old = DEFAULTS) {
  s = { ...old, ...(s && typeof s === 'object' ? s : {}) };
  const int = (v, lo, hi, d) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
  const custom = (Array.isArray(s.custom) ? s.custom : []).slice(0, 500).map(w => clean(w, 40)).filter(Boolean);
  return {
    mode: s.mode === 'scritta' ? 'scritta' : 'voce', giri: int(s.giri, 1, 3, 1),
    guess: !!s.guess, hint: !!s.hint, multi: !!s.multi, nImp: int(s.nImp, 2, 50, 2),
    timer: !!s.timer, secs: int(s.secs, 10, 180, 45),
    cats: Object.keys(PAROLE).filter(c => Array.isArray(s.cats) && s.cats.includes(c)),
    custom: [...new Map(custom.map(w => [norm(w) || w, w])).values()], useCustom: !!s.useCustom
  };
}

const bump = room => { room.v++; };
const online = (p, now = Date.now()) => now - p.seen < ONLINE_MS;
const byId = (room, id) => room.players.find(p => p.id === id);

function addPlayer(room, name) {
  name = clean(name, 16);
  if (!name) err('Scrivi il tuo nome.');
  const same = room.players.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (same) {
    if (online(same)) err('C\'è già un giocatore con questo nome.');
    same.token = randomBytes(16).toString('hex'); same.seen = Date.now(); bump(room); // rientra dopo aver perso il collegamento
    return same;
  }
  const p = { id: 'p' + (++room.n), token: randomBytes(16).toString('hex'), name, look: room.n - 1, score: 0, seen: Date.now(), on: true };
  room.players.push(p); bump(room);
  return p;
}

function create(name, settings) {
  let code; do { code = Array.from({ length: 4 }, () => pick('ABCDEFGHJKLMNPQRSTUVWXYZ')).join(''); } while (rooms.has(code));
  const room = { code, v: 1, n: 0, players: [], hostId: null, settings: cleanSettings(settings), phase: 'lobby', round: 0, used: new Set(), r: null, note: '', touched: Date.now() };
  const p = addPlayer(room, name);
  room.hostId = p.id; rooms.set(code, room);
  return { code, token: p.token };
}
function getRoom(code) { return rooms.get(String(code || '').toUpperCase().trim()) || err('Stanza non trovata. Controlla il codice.'); }
function join(code, name) { const room = getRoom(code); const p = addPlayer(room, name); return { code: room.code, token: p.token }; }
function auth(code, token) {
  const room = getRoom(code), p = room.players.find(x => x.token === token);
  if (!p) err('Non fai più parte di questa stanza.');
  p.seen = room.touched = Date.now();
  if (!p.on) { p.on = true; bump(room); }
  return [room, p];
}

function pool(s) {
  const out = [];
  for (const c of s.cats) for (const w of PAROLE[c]) out.push({ w, c });
  if (s.useCustom) for (const w of s.custom) out.push({ w, c: 'Le vostre parole' });
  return out;
}
const maxImp = n => Math.max(1, Math.floor((n - 1) / 2));

// L'impostore può parlare per primo, ma di rado: 1 volta su 10 circa (meno, se i giocatori sono tantissimi).
const RARO = 0.1;
function ordine(ids, imp) {
  const veri = ids.filter(i => !imp.includes(i)), falsi = ids.filter(i => imp.includes(i));
  if (!veri.length || !falsi.length) return shuffle(ids);
  const raro = randomInt(10000) < 10000 * Math.min(RARO, falsi.length / ids.length);
  const first = pick(raro ? falsi : veri);
  return [first, ...shuffle(ids.filter(i => i !== first))];
}

function startRound(room) {
  const ids = room.players.filter(p => online(p)).map(p => p.id), s = room.settings;
  if (ids.length < 3) err('Servono almeno 3 giocatori collegati.');
  const all = pool(s);
  if (!all.length) err('Scegli almeno una categoria o aggiungi le vostre parole.');
  let free = all.filter(x => !room.used.has(x.w));
  if (!free.length) { room.used.clear(); free = all; }
  const { w, c } = pick(free); room.used.add(w);
  const rs = s.mode === 'scritta' ? { ...s, timer: true, secs: SECS_DISTANZA } : { ...s };
  const k = s.multi ? Math.min(s.nImp, maxImp(ids.length)) : 1;
  const imp = shuffle(ids).slice(0, k);
  const order = ordine(ids, imp);
  room.round++; room.note = ''; room.phase = 'reveal';
  room.r = { word: w, cat: c, imp, order, s: rs, ready: new Set(), giro: 1, turn: 0, clues: [], deadline: 0, votes: {}, cands: null, result: null };
  bump(room);
}

// A distanza ogni turno dura sempre 60 secondi, così la partita non resta ferma.
const SECS_DISTANZA = 60;
const setClock = r => { r.deadline = r.s.timer ? Date.now() + r.s.secs * 1000 : 0; };
function startClues(room) { room.phase = 'clues'; setClock(room.r); bump(room); }
function nextTurn(room, text) {
  const r = room.r;
  r.clues.push({ id: r.order[r.turn], giro: r.giro, text });
  if (++r.turn >= r.order.length) { r.turn = 0; r.giro++; }
  // Se nessuno ha ancora scritto nulla, chi viene dopo è di fatto il primo: vale la stessa regola.
  // L'ordine di chi manca si rimescola sempre, non solo quando tocca all'impostore: altrimenti il cambio lo farebbe scoprire.
  if (r.s.mode === 'scritta' && !r.clues.some(c => c.text)) {
    r.order = [...r.order.slice(0, r.turn), ...ordine(r.order.slice(r.turn), r.imp)];
  }
  if (r.giro > r.s.giri) { room.phase = 'vote'; r.deadline = 0; } else setClock(r);
  bump(room);
}
function tally(room) {
  const r = room.r, n = {};
  for (const v of Object.values(r.votes)) n[v] = (n[v] || 0) + 1;
  const top = Math.max(0, ...Object.values(n)), best = Object.keys(n).filter(i => n[i] === top);
  if (!top) err('Serve almeno un voto.');
  if (best.length > 1 && !r.cands) { r.cands = best; r.firstVotes = r.votes; r.votes = {}; bump(room); return; }
  const caught = best.length === 1 && r.imp.includes(best[0]) ? best[0] : null;
  r.result = { voted: best, counts: n, caught, tie: best.length > 1, gain: {}, guess: null };
  const give = (id, k) => { r.result.gain[id] = (r.result.gain[id] || 0) + k; const p = byId(room, id); if (p) p.score += k; };
  // Impostore scoperto: il punto va solo a chi, nel voto decisivo, ha votato davvero un impostore.
  if (caught) r.order.filter(i => !r.imp.includes(i) && r.imp.includes(r.votes[i])).forEach(i => give(i, 1));
  else r.imp.forEach(i => give(i, 2));
  if (caught && r.s.guess) { room.phase = 'guess'; setClock(r); } else { room.phase = 'result'; r.deadline = 0; }
  bump(room);
}
function doGuess(room, text) {
  const r = room.r, g = clean(text, 40), ok = !!g && guessOk(g, r.word, pool(r.s).map(x => x.w));
  r.result.guess = { text: g, ok };
  if (ok) { const id = r.result.caught; r.result.gain[id] = 1; const p = byId(room, id); if (p) p.score++; }
  room.phase = 'result'; r.deadline = 0; bump(room);
}
const canVote = (r, id) => r.order.includes(id);
function maybeTally(room) { const r = room.r; if (r.order.length && r.order.every(i => r.votes[i])) tally(room); }

function remove(room, id) {
  const p = byId(room, id); if (!p) return;
  room.players = room.players.filter(x => x !== p);
  if (!room.players.length) { rooms.delete(room.code); return; }
  if (room.hostId === id) room.hostId = (room.players.find(x => online(x)) || room.players[0]).id;
  bump(room);
  const r = room.r;
  if (!r || ['lobby', 'result'].includes(room.phase) || !r.order.includes(id)) return;
  if (room.phase === 'guess') { if (r.result.caught === id) doGuess(room, ''); return; }
  const at = r.order.indexOf(id);
  if (r.imp.includes(id) || r.order.length - 1 < 3) {
    room.phase = 'lobby'; room.r = null; room.note = `Round annullato: ${p.name} è uscito.`; return;
  }
  r.order.splice(at, 1); delete r.votes[id];
  for (const k in r.votes) if (r.votes[k] === id) delete r.votes[k];
  if (r.cands) { r.cands = r.cands.filter(i => i !== id); if (r.cands.length < 2) { r.cands = null; r.votes = {}; } }
  // Se esce il primo prima che qualcuno abbia parlato, si sorteggia un nuovo ordine con la stessa regola.
  if (!r.clues.length && r.turn === 0 && at === 0) r.order = ordine(r.order, r.imp);
  if (room.phase === 'reveal') { if (r.order.every(i => r.ready.has(i))) startClues(room); }
  else if (room.phase === 'clues') {
    if (at < r.turn) r.turn--;
    else if (at === r.turn) {
      if (r.turn >= r.order.length) { r.turn = 0; r.giro++; }
      if (r.giro > r.s.giri) { room.phase = 'vote'; r.deadline = 0; } else setClock(r);
    }
  } else if (room.phase === 'vote') maybeTally(room);
}

function act(code, token, a) {
  const [room, me] = auth(code, token), r = room.r, host = room.hostId === me.id;
  const need = (ok, m = 'Questa azione non è più disponibile.') => ok || err(m);
  const hostOnly = () => need(host, 'Può farlo solo chi ha creato la stanza.');
  // Un tocco arrivato in ritardo non deve agire sul turno successivo.
  if (a.step !== undefined && a.step !== step(room)) return;
  switch (a.type) {
    case 'settings': hostOnly(); need(['lobby', 'result'].includes(room.phase)); room.settings = cleanSettings(a.settings, room.settings); bump(room); break;
    case 'start': hostOnly(); need(['lobby', 'result'].includes(room.phase)); startRound(room); break;
    case 'lobby': hostOnly(); need(room.phase === 'result'); room.phase = 'lobby'; room.r = null; bump(room); break;
    case 'reset': hostOnly(); need(['lobby', 'result'].includes(room.phase)); room.players.forEach(p => p.score = 0); room.round = 0; room.phase = 'lobby'; room.r = null; bump(room); break;
    case 'kick': hostOnly(); need(a.id !== me.id); remove(room, a.id); break;
    case 'leave': remove(room, me.id); break;
    case 'ready': need(room.phase === 'reveal' && r.order.includes(me.id)); r.ready.add(me.id); bump(room); if (r.order.every(i => r.ready.has(i))) startClues(room); break;
    case 'say': {
      need(room.phase === 'clues' && r.order[r.turn] === me.id, 'Non è il tuo turno.');
      if (r.s.mode === 'voce') { nextTurn(room, null); break; }
      const t = clean(a.text, 30); need(t, 'Scrivi una parola.'); need(!/\s/.test(t), 'Una parola sola, senza spazi.');
      need(!r.clues.some(c => c.text && norm(c.text) === norm(t)), 'Questa parola è già stata detta.');
      nextTurn(room, t); break;
    }
    case 'vote':
      need(room.phase === 'vote' && canVote(r, me.id)); need(!a.re === !r.cands, 'La votazione è cambiata: vota di nuovo.');
      need(a.id !== me.id && r.order.includes(a.id) && (!r.cands || r.cands.includes(a.id)), 'Voto non valido.');
      r.votes[me.id] = a.id; bump(room); maybeTally(room); break;
    case 'guess': need(room.phase === 'guess' && r.result.caught === me.id); need(clean(a.text, 40), 'Scrivi una parola.'); doGuess(room, a.text); break;
    case 'force': hostOnly();
      if (room.phase === 'reveal') startClues(room);
      else if (room.phase === 'clues') nextTurn(room, r.s.mode === 'voce' ? null : '');
      else if (room.phase === 'vote') tally(room);
      else if (room.phase === 'guess') doGuess(room, '');
      break;
    default: err('Azione sconosciuta.');
  }
}
const step = room => room.r ? [room.round, room.phase, room.r.giro, room.r.turn, room.r.cands ? 1 : 0].join('.') : room.phase;

// Quello che vede UN giocatore. La parola e i ruoli non escono mai dal server prima del tempo.
function view(room, me) {
  const r = room.r, end = room.phase === 'result';
  const out = {
    code: room.code, v: room.v, step: step(room), me: me.id, host: room.hostId, phase: room.phase, round: room.round, note: room.note,
    settings: { ...room.settings, custom: undefined, nCustom: room.settings.custom.length }, cats: Object.keys(PAROLE), maxImp: maxImp(room.players.filter(p => online(p)).length),
    players: room.players.map(p => ({ id: p.id, name: p.name, look: p.look, score: p.score, on: p.on }))
  };
  if (!r) return out;
  const inGame = r.order.includes(me.id), imp = r.imp.includes(me.id);
  out.r = {
    in: inGame, order: r.order, nImp: r.imp.length, mode: r.s.mode, giri: r.s.giri, giro: r.giro, turn: r.order[r.turn], clues: r.clues,
    left: r.deadline ? Math.max(0, r.deadline - Date.now()) : null, secs: r.s.secs, cands: r.cands,
    role: !inGame ? null : imp ? { imp: true, hint: r.s.hint ? r.cat : null } : { imp: false, word: r.word },
    ready: [...r.ready], voted: Object.keys(r.votes), myVote: r.votes[me.id] || null
  };
  if (room.phase === 'guess') out.r.caught = r.result.caught;
  if (end) out.r.result = { ...r.result, word: r.word, cat: r.cat, imp: r.imp, votes: r.votes, firstVotes: r.firstVotes || null };
  return out;
}
function state(code, token, v) { const [room, me] = auth(code, token); return +v === room.v ? { same: true } : view(room, me); }

function tick(now = Date.now()) {
  for (const room of rooms.values()) {
    if (now - room.touched > IDLE_MS) { rooms.delete(room.code); continue; }
    for (const p of room.players) if (p.on !== online(p, now)) { p.on = !p.on; bump(room); }
    const h = byId(room, room.hostId);
    if (h && now - h.seen > HOST_MS) { const n = room.players.find(p => p.on); if (n) { room.hostId = n.id; bump(room); } }
    const r = room.r;
    if (r && r.deadline && now >= r.deadline) {
      if (room.phase === 'clues') nextTurn(room, '');
      else if (room.phase === 'guess') doGuess(room, '');
    }
  }
}
module.exports = { rooms, create, join, act, state, tick, guessOk, getRoom };
