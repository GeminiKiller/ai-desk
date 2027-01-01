// What is on people's screens: the real words they are writing, and nothing made up. The same work
// shows in three places: on the laptops and the wall in the 3D office, in a window that shows one
// screen up close, and in one that shows them all.
import { el, icon, prose, withoutHandoffs, handoff, forYou, forLater } from './kit.js';
import { DESKS, DOING, LAYOUTS, layoutOf } from './world.js';
import { SHOT } from './gl.js';
import { planCard } from './plan.js';
import { dayOf, noon, weekday, fallsOn, nextDue, clock } from './dates.js';

const flat = (app, s) => app.chat.names(withoutHandoffs(s, app.state.settings.boss)).replace(/[*_`#>|]/g, '').replace(/[ \t]+/g, ' ').trim();

// What someone is doing, and the words that belong on their screen.
function workOf(app, p) {
  const s = app.state, st = app.status(p.id), busy = st.doing > 0 && st.doing < DOING.ready;
  const own = s.chats[p.id] ?? [], room = s.chats.all ?? [];
  const theirs = (l) => l.who === p.id && ['say', 'pass', 'notes'].includes(l.kind);
  const last = [own.findLast(theirs), room.findLast(theirs)].filter(Boolean).sort((a, b) => b.at - a.at)[0] ?? null;
  const inRoom = busy ? st.room : !!last && room.includes(last);
  // The message that this is an answer to.
  const until = busy ? own.length : own.indexOf(last);
  const ask = inRoom ? null : own.slice(0, Math.max(0, until)).findLast((l) => l.who !== p.id && l.kind !== 'trouble');
  const topic = inRoom && s.meeting ? room.findLast((l) => l.who === 'you')?.text : '';
  const word = busy ? (st.draft ? 'Writing' : st.doing === DOING.working ? 'Working' : 'Thinking')
    : { [DOING.ready]: 'Has an answer', [DOING.stuck]: 'Needs a look', [DOING.asks]: 'Needs you' }[st.doing] ?? (s.meeting?.who.includes(p.id) ? 'In a meeting' : 'Free');
  return { busy, word, st, last, inRoom, ask: ask?.text ?? topic ?? '', from: ask && ask.who !== 'you' ? app.known(ask.who)?.name : '', live: busy ? st.draft : '', steps: st.steps ?? [] };
}

// The pictures for the 3D office

const C = { glass: '#0a1a19', line: '#17332f', text: '#d8ece4', dim: '#7fa399', mint: '#7ff0c4', custard: '#f2cf66', coral: '#ff7d5e' };
const TONE = { Writing: C.mint, Working: C.custard, Thinking: C.custard, 'Has an answer': C.coral, 'Needs you': C.coral, 'Needs a look': C.coral };
const SIGN = '"Barlow Condensed", "Arial Narrow", sans-serif', BODY = 'Barlow, system-ui, sans-serif';
const BOARD = DESKS, AIR = DESKS + 1, TAPE = DESKS + 2, PAGE = DESKS + 4;

function wrap(g, text, wide, most, fromEnd) {
  const out = [];
  // Only what can fit is measured: the end of a text that is being written, or its beginning.
  const part = fromEnd ? text.slice(-700) : text.slice(0, 700);
  for (const para of part.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > wide) { out.push(line); line = word; } else line = next;
    }
    if (line.trim()) out.push(line);
    if (!fromEnd && out.length > most) break;
  }
  return fromEnd ? out.slice(-most) : out.slice(0, most);
}

export class Screens {
  constructor(app, renderer) {
    this.app = app;
    this.renderer = renderer;
    this.stale = new Set();
    this.all();
    this.next = 0;
    // After the browser took the graphics away and gave them back.
    renderer.painted = () => this.all();
    document.fonts?.ready.then(() => this.all());
  }

  all() { for (let i = 0; i < DESKS + 3; i++) this.stale.add(i); this.stale.add(PAGE); }
  calendar() { this.stale.add(PAGE); }
  // Something about `id` has changed. Without one it is the to-do list.
  touch(id) {
    const p = id && this.app.person(id);
    if (p) this.stale.add(p.desk); else if (!id) this.stale.add(BOARD);
    this.stale.add(TAPE);
  }

  // Paints what has changed, a few times a second at most.
  tick(now, slow) {
    const today = dayOf(Date.now());
    if (today !== this.today) { this.today = today; this.stale.add(PAGE); }
    if (!this.stale.size || now < this.next || !this.app.state) return;
    this.next = now + (slow ? 2500 : 300);
    const wall = LAYOUTS[layoutOf(this.app.state.settings.desks)].id === 'trading', done = [];
    for (const i of this.stale) {
      // Only the trading floor has a wall to see these on.
      if (!wall && (i === BOARD || i === TAPE)) continue;
      if (i === TAPE) { const [a, b] = this.#tape(); done.push([TAPE, a], [TAPE + 1, b]); }
      else done.push([i, i === BOARD ? this.#board() : i === AIR ? this.#air() : i === PAGE ? this.#page() : this.#one(i)]);
      this.stale.delete(i);
    }
    this.renderer.show(done);
  }

  #sheet() {
    const c = el('canvas', { width: SHOT.w, height: SHOT.h }), g = c.getContext('2d');
    g.fillStyle = C.glass;
    g.fillRect(0, 0, SHOT.w, SHOT.h);
    g.textBaseline = 'alphabetic';
    return [c, g];
  }

  #one(desk) {
    const { app } = this, [c, g] = this.#sheet(), p = app.state.team.find((q) => q.desk === desk);
    if (!p) {
      g.fillStyle = C.line;
      g.fillRect(0, 0, 196, SHOT.h);
      g.fillStyle = C.dim;
      g.fillRect(94, 118, 8, 84); g.fillRect(56, 156, 84, 8);
      g.font = `600 46px ${SIGN}`;
      g.fillText('Free desk', 226, 176);
      return c;
    }
    const w = workOf(app, p), tone = TONE[w.word];
    g.drawImage(app.face(p, 196), 0, 0, 196, 196);
    g.fillStyle = tone ?? C.line;
    g.fillRect(0, 196, 196, 124);
    g.fillStyle = tone ? C.glass : C.text;
    g.font = `700 54px ${SIGN}`;
    g.fillText(p.name, 14, 252, 170);
    g.font = `600 32px ${SIGN}`;
    g.fillText(w.word, 14, 294, 170);
    g.font = `500 27px ${BODY}`;
    const text = w.live ? flat(app, w.live) : w.busy ? w.steps.map((t) => `${t} ...`).join('\n') : w.last ? flat(app, w.last.text) : p.role;
    g.fillStyle = w.live ? C.text : w.busy ? C.custard : tone ? C.text : C.dim;
    const lines = wrap(g, text, 276, 9, w.busy);
    lines.forEach((l, i) => g.fillText(l, 216, 42 + i * 33));
    if (w.live) { g.fillStyle = C.mint; g.fillRect(220 + g.measureText(lines.at(-1) ?? '').width, 20 + (lines.length - 1) * 33, 13, 26); }
    return c;
  }

  #board() {
    const { app } = this, [c, g] = this.#sheet(), s = app.state, { open, yours } = planCard(s);
    g.fillStyle = C.custard;
    g.fillRect(0, 0, SHOT.w, 66);
    g.fillStyle = C.glass;
    g.font = `700 48px ${SIGN}`;
    g.fillText('To do', 20, 49);
    g.font = `600 32px ${SIGN}`;
    g.textAlign = 'right';
    g.fillText(yours ? `${yours} for you` : open ? `${open} open` : '', SHOT.w - 20, 46);
    g.textAlign = 'left';
    const order = { asks: 0, ready: 1, doing: 2, todo: 3, done: 4 }, jobs = [...s.plan].sort((a, b) => order[a.state] - order[b.state]).slice(0, 6);
    if (!jobs.length) {
      g.fillStyle = C.dim;
      g.font = `500 28px ${BODY}`;
      wrap(g, 'Nothing on the list. Jobs from meetings land here, and you can write one down.', 460, 4).forEach((l, i) => g.fillText(l, 22, 128 + i * 38));
    }
    jobs.forEach((t, i) => {
      const y = 106 + i * 40, yes = t.state === 'done', hot = t.state === 'asks' || t.state === 'ready';
      g.fillStyle = hot ? C.coral : t.state === 'doing' ? C.custard : yes ? C.mint : C.dim;
      g.fillRect(22, y - 19, 20, 20);
      if (!yes && !hot && t.state !== 'doing') { g.fillStyle = C.glass; g.fillRect(25, y - 16, 14, 14); }
      g.fillStyle = yes ? C.dim : C.text;
      g.font = `600 30px ${SIGN}`;
      const who = t.who === 'you' ? 'You' : app.known(t.who)?.name ?? t.who;
      g.fillText(who, 56, y, 92);
      g.font = `500 25px ${BODY}`;
      g.fillText(wrap(g, flat(app, t.text).replace(/\s*\n\s*/g, ' '), 330, 1)[0] ?? '', 156, y);
    });
    return c;
  }

  // The calendar on the wall: today in large figures, the month with the days that have a job, and
  // what comes next.
  #page() {
    const { app } = this, [c, g] = this.#sheet(), s = app.state, now = Date.now(), today = dayOf(now), d = noon(today), sunday = weekday(today) === 7;
    const P = { paper: '#fbf7ec', ink: '#1b3a35', dim: '#a9aca0', red: '#d2452c', jade: '#2f7d6b', line: '#e4dfcf', custard: '#f2cf66' }, tone = sunday ? P.red : P.jade;
    g.fillStyle = P.paper; g.fillRect(0, 0, SHOT.w, SHOT.h);
    g.fillStyle = tone; g.fillRect(0, 0, 206, 58);
    g.fillStyle = '#fff'; g.font = `700 40px ${SIGN}`; g.textAlign = 'center';
    g.fillText(d.toLocaleDateString('en', { month: 'long' }).toUpperCase(), 103, 43, 190);
    g.fillStyle = tone; g.font = `700 214px ${SIGN}`;
    g.fillText(String(d.getDate()), 103, 232, 196);
    g.font = `600 38px ${SIGN}`; g.fillStyle = P.ink;
    g.fillText(d.toLocaleDateString('en', { weekday: 'long' }), 103, 290, 190);
    g.fillStyle = P.line; g.fillRect(206, 0, 3, SHOT.h);
    const first = today - d.getDate() + 1, days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), jobs = s.calendar.jobs.filter((r) => r.on);
    const x = (k) => 240 + k * 41, rows = Math.ceil((weekday(first) - 1 + days) / 7), y = (k) => 62 + k * (rows > 5 ? 31 : 36);
    g.font = `700 21px ${SIGN}`;
    'MTWTFSS'.split('').forEach((l, k) => { g.fillStyle = k === 6 ? P.red : P.dim; g.fillText(l, x(k), 28); });
    for (let n = 0; n < days; n++) {
      const k = weekday(first + n) - 1, row = Math.floor((n + weekday(first) - 1) / 7), due = jobs.some((r) => fallsOn(r, first + n)), is = first + n === today;
      if (due || is) { g.fillStyle = is ? tone : P.custard; g.beginPath(); g.roundRect(x(k) - 18, y(row) - 21, 36, 29, 7); g.fill(); }
      if (due && is) { g.fillStyle = P.custard; g.beginPath(); g.arc(x(k) + 15, y(row) - 18, 7, 0, 7); g.fill(); }
      g.fillStyle = is ? '#fff' : k === 6 ? P.red : P.ink;
      g.font = `${is || due ? 700 : 500} 25px ${SIGN}`;
      g.fillText(String(n + 1), x(k), y(row) + 2);
    }
    const next = jobs.map((r) => [nextDue(r, now), r]).filter(([t]) => t).sort((a, b) => a[0] - b[0])[0];
    g.textAlign = 'left';
    g.fillStyle = P.line; g.fillRect(222, 254, 276, 2);
    if (next) {
      const [t, r] = next, p = app.person(r.who), on = dayOf(t) - today;
      if (p) g.drawImage(app.face(p, 88), 222, 264, 46, 46);
      g.fillStyle = P.ink; g.font = `700 24px ${SIGN}`;
      g.fillText(`${on === 0 ? 'Today' : on === 1 ? 'Tomorrow' : noon(dayOf(t)).toLocaleDateString('en', { weekday: 'long' })}, ${clock(r.at)}`, p ? 278 : 222, 283, 222);
      g.font = `500 21px ${BODY}`;
      g.fillText(wrap(g, r.text.replace(/\s*\n\s*/g, ' '), p ? 218 : 274, 1)[0] ?? '', p ? 278 : 222, 307);
    } else { g.fillStyle = P.dim; g.font = `500 21px ${BODY}`; g.fillText('Nothing planned. Click to add.', 222, 294, 276); }
    return c;
  }

  // Painted narrow, because the sign it goes on is wide.
  #air() {
    const [c, g] = this.#sheet();
    g.fillStyle = '#c93a24';
    g.fillRect(0, 0, SHOT.w, SHOT.h);
    g.setTransform(0.36, 0, 0, 1, SHOT.w / 2, 0);
    g.fillStyle = '#fff3dc';
    g.font = `700 270px ${SIGN}`;
    g.textAlign = 'center';
    g.fillText('ON AIR', 0, 255);
    return c;
  }

  // One long line of who does what, cut into four strips. It says itself that it has no prices.
  #tape() {
    const { app } = this, s = app.state, { open, yours } = planCard(s), long = SHOT.w * 8, high = SHOT.h / 4;
    const c = el('canvas', { width: long, height: high }), g = c.getContext('2d');
    g.font = `700 60px ${SIGN}`;
    const parts = s.team.map((p) => { const w = workOf(app, p).word; return [p.name.toUpperCase(), w.toLowerCase(), TONE[w] ?? C.dim]; });
    parts.push(['TO DO', yours ? `${yours} for you` : open ? `${open} open` : 'nothing open', yours ? C.coral : C.mint]);
    parts.push(['THIS WALL', 'your team’s work, not live prices', C.custard]);
    const size = ([a, b]) => g.measureText(a).width + 18 + g.measureText(b).width, gap = 90;
    let list = [], used = 0;
    for (let i = 0; used < long; i++) {
      const p = parts[i % parts.length], w = size(p) + gap;
      if (used + w > long) break;
      list.push(p); used += w;
    }
    const spare = (long - used) / Math.max(1, list.length);
    let x = gap / 2;
    for (const p of list) {
      g.fillStyle = C.text; g.fillText(p[0], x, 60);
      g.fillStyle = p[2]; g.fillText(p[1], x + g.measureText(p[0]).width + 18, 60);
      x += size(p) + gap + spare;
    }
    // Two strips fill the right half of the row, one above the other two.
    return [0, 1].map((k) => {
      const [t, h] = this.#sheet();
      for (let i = 0; i < 4; i++) h.drawImage(c, (i * 2 + k) * SHOT.w, 0, SHOT.w, high, 0, i * high, SHOT.w, high);
      return t;
    });
  }
}

// One screen up close

const when = (at) => { const d = new Date(at), time = d.toLocaleTimeString([], { timeStyle: 'short' }); return new Date().toDateString() === d.toDateString() ? `at ${time}` : `on ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${time}`; };

// Keeps a window up to date for as long as it is open.
function watching(node, paint) {
  let queued = false;
  const again = () => {
    if (!node.isConnected) { for (const n of ['work', 'office', 'plan']) document.removeEventListener(n, again); return; }
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (node.isConnected) paint(); });
  };
  for (const n of ['work', 'office', 'plan']) document.addEventListener(n, again);
}

// A reply with the names of teammates it hands work to.
function page(app, text) {
  const boss = app.state.settings.boss, out = document.createDocumentFragment();
  let part = [];
  const flush = () => { if (part.join('').trim()) out.append(prose(app.chat.names(part.join('\n')))); part = []; };
  for (const line of text.split('\n')) {
    const h = handoff(line);
    if (!h) { part.push(line); continue; }
    flush();
    const mine = forYou(h.names, boss);
    out.append(el('p', { class: 'hand' }, el('b', {}, mine ? 'A question for you: ' : forLater(h.names) ? 'For the calendar: ' : `For ${h.names.map((n) => app.state.team.find((p) => p.id === n || p.name.toLowerCase() === n)?.name ?? n).join(' and ')}: `), app.chat.names(h.job)));
  }
  flush();
  return out;
}

export function screenDialog(app, id, { wall = false } = {}) {
  const team = () => [...app.state.team].sort((a, b) => a.desk - b.desk);
  let at = id, shut = null;
  const face = el('span', { class: 'pic' }), name = el('h2'), state = el('p', { class: 'state', role: 'status' });
  const steps = el('ol', { class: 'steps' }), paper = el('div', { class: 'page msg', tabIndex: 0 }), ask = el('p', { class: 'asked' });
  const stop = el('button', { type: 'button', class: 'stop', on: { click: () => app.quiet('stop', { who: at }) } }, icon('stop'), 'Stop');
  const chat = el('button', { type: 'button', class: 'main', on: { click: () => { shut(); app.chat.show(at); } } });
  const turn = (by) => { const t = team(), i = t.findIndex((p) => p.id === at); at = t[(i + by + t.length) % t.length].id; told = false; paint(true); app.watch(at, wall); };
  const arrow = (by, text) => el('button', { type: 'button', class: 'round', 'aria-label': text, title: text, on: { click: () => turn(by) } }, icon(by < 0 ? 'back' : 'next'));
  const root = el('div', { class: 'sheet screen', on: { keydown: (e) => { if (e.target !== paper && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) turn(e.key === 'ArrowLeft' ? -1 : 1); } } },
    el('header', {}, face, el('div', { class: 'who' }, name, state)),
    el('div', { class: 'glass' }, ask, steps, paper),
    el('div', { class: 'row' }, chat, stop, el('button', { type: 'button', class: 'all', on: { click: () => screensDialog(app) } }, icon('screen'), 'All screens'),
      el('div', { class: 'turn' }, arrow(-1, 'The screen before'), arrow(1, 'The next screen'))));
  let shown = '', told = false;

  function paint(fresh = false) {
    const p = app.person(at);
    if (!p) { shut(); return; }
    const w = workOf(app, p), near = fresh || paper.scrollHeight - paper.scrollTop - paper.clientHeight < 60;
    if (fresh || shown !== at) { face.replaceChildren(app.face(p, 128)); shown = at; }
    name.textContent = `${p.name}’s screen`;
    const step = w.busy && w.st.doing === DOING.working ? w.st.step : '';
    state.textContent = w.busy ? `${step || w.word}${w.inRoom ? ' for the meeting' : ''}` : w.last ? `${w.word}. Last wrote ${when(w.last.at)}` : 'Nothing written yet';
    root.dataset.busy = w.busy;
    ask.replaceChildren(...(w.ask ? [el('b', {}, w.from ? `${w.from} asked:` : w.inRoom ? 'The meeting is about:' : 'You asked:'), ' ', short(app.chat.names(w.ask))] : []));
    ask.hidden = !w.ask;
    steps.replaceChildren(...(w.busy ? w.steps : []).map((t, i, all) => el('li', { class: i === all.length - 1 && !w.live && w.st.doing === DOING.working ? 'now' : '' }, t)));
    steps.hidden = !w.busy || !w.steps.length;
    const text = w.busy ? w.live : w.last?.text ?? '';
    paper.replaceChildren(text ? page(app, text) : el('p', { class: 'empty' }, w.busy ? `${p.name} has not written anything yet. The words appear here as they come.` : `Give ${p.name} something to do, and you can watch it appear here.`));
    paper.classList.toggle('writing', w.busy && !!w.live);
    // Follows the writing, unless you have scrolled up to read.
    if (w.busy && near) paper.scrollTop = paper.scrollHeight; else if (fresh) paper.scrollTop = 0;
    chat.replaceChildren(icon('chat'), `Talk to ${p.name}`);
    stop.hidden = !w.busy || w.inRoom;
    // An answer that stands here in full has been read.
    if (w.st.doing !== DOING.ready) told = false;
    else if (!told && !w.inRoom && w.last && !document.hidden) { told = true; app.quiet('seen', { who: at }); }
  }

  // From the room the camera flies to the screen first, and then the window opens.
  const dive = !document.querySelector('dialog').open;
  app.dialog((close) => { shut = close; return root; }, { wide: true, closed: () => app.watch(null) });
  $wide(root);
  root.closest('dialog').classList.toggle('dive', dive);
  paint(true);
  app.watch(at, wall);
  watching(root, () => paint());
}

const $wide = (root) => root.closest('dialog').classList.add('monitor');
const short = (t) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > 220 ? `${s.slice(0, 220).replace(/\s\S*$/, '')} ...` : s; };

// Everyone's screen at once

export function screensDialog(app) {
  const list = el('ul', { class: 'wall' }), rows = new Map(), lead = el('p', { class: 'lead' });
  function paint() {
    const team = [...app.state.team].sort((a, b) => a.desk - b.desk);
    const busy = team.filter((p) => workOf(app, p).busy).length;
    lead.textContent = busy ? `${busy} ${busy === 1 ? 'person is' : 'people are'} at work now. Click a screen to read along.` : 'Nobody is busy right now. Click a screen to read what they wrote last.';
    for (const p of team) {
      let r = rows.get(p.id);
      if (!r) {
        r = { text: el('span', { class: 'text' }), word: el('em'), name: el('b') };
        r.root = el('li', {}, el('button', { type: 'button', on: { click: () => screenDialog(app, p.id) } }, r.text, el('span', { class: 'foot' }, app.face(p, 64), r.name, r.word)));
        rows.set(p.id, r);
      }
      const w = workOf(app, p), text = w.live ? flat(app, w.live).slice(-420) : w.busy ? w.steps.at(-1) ?? 'Thinking' : w.last ? flat(app, w.last.text).slice(0, 420) : 'Nothing written yet';
      r.name.textContent = p.name;
      r.word.textContent = w.word;
      if (r.text.textContent !== text) r.text.textContent = text;
      r.root.dataset.tone = w.live ? 'live' : w.busy ? 'busy' : TONE[w.word] ? 'hot' : '';
      list.append(r.root);
    }
    for (const [id, r] of rows) if (!app.person(id)) { r.root.remove(); rows.delete(id); }
  }
  app.dialog(() => el('div', { class: 'sheet screens' }, el('h2', {}, 'All screens'), lead, list), { wide: true });
  $wide(list);
  paint();
  watching(list, paint);
}
