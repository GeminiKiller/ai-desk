// The page: keeps a copy of the office's state, draws it, and turns clicks into calls.
import { loadWorld, layoutOf, DESKS, HIT, YOU, DOING, PLACE, POST } from './world.js';
import { Renderer } from './gl.js';
import { el, icon, call, questionIn, withoutHandoffs } from './kit.js';
import { Chat } from './chat.js';
import { hireDialog } from './hire.js';
import { askForIntern, MENTOR_ONLY } from './interns.js';
import { settingsDialog, brainName } from './connect.js';
import { welcomeDialog } from './setup.js';
import { boardDialog } from './board.js';
import { handbookDialog, sopDialog } from './handbook.js';
import { talk, closeCard, voiceDialog } from './voice.js';
import { planDialog, planCard } from './plan.js';
import { breakCard, breakOf } from './run.js';
import { Screens, screenDialog, screensDialog } from './screens.js';
import { Decor } from './decorate.js';
import { Walk } from './walk.js';
import { newsCard } from './open.js';
import { namesDialog, officeName } from './names.js';
import { cabinetDialog, deskDialog, deskPapers, nameOf } from './files.js';
import { asksDialog, waiting } from './change.js';
import { droppedFiles, ready, MOST } from './hand.js';
import { jobDialog, steps, did } from './job.js';
import { calendarDialog, repeatDialog, dueCard, tellTime } from './calendar.js';

const $ = (id) => document.getElementById(id);
const BACKDROPS = [0xe7c25a, 0xb7d3c4, 0xe39a8b, 0x9fc3cf, 0xd9c7e0, 0xe8b27a];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 820px)');

export const app = {
  state: null,
  open: null,
  call: (name, body) => call(name, body).catch((e) => { note(e.message, true); throw e; }),
  quiet: (name, body) => { call(name, body).catch((e) => note(e.message, true)); },
  note, face, show, hire, connect, settings, dialog, go,
  person: (id) => app.state.team.find((p) => p.id === id),
  // Also people who no longer work here, for what they said when they did.
  known: (id) => app.person(id) ?? app.state.bench.find((p) => p.id === id),
  status: (id) => (app.state.status[id] ??= { doing: 0, draft: '', step: '', room: false, steps: [] }),
  preview: null,
  plan: (layout) => world?.plan(layout),
  intern: (id) => askForIntern(app, id),
  // The free desk that is nearest to another one.
  deskNear(desk) {
    const plan = world?.plan(layoutOf(app.state.settings.desks)), taken = new Set(app.state.team.map((p) => p.desk));
    const far = (d) => (plan ? Math.hypot(plan[d * PLACE] - plan[desk * PLACE], plan[d * PLACE + 1] - plan[desk * PLACE + 1]) : Math.abs(d - desk));
    return [...Array(DESKS).keys()].filter((d) => !taken.has(d)).sort((a, b) => far(a) - far(b))[0] ?? DESKS;
  },
  // Takes the camera to someone's screen, or back to where it was.
  watch: (id, wall) => { if (id) world?.watch(app.person(id).desk, wall); else look(); },
  lost: () => lost(true),
  put,
  plan_job: (job) => repeatDialog(app, job),
  openDesk: (id) => deskDialog(app, id),
  // Somebody gets a sheet of paper thrown to them, and a drawer of the cabinet slides open.
  caught: (id) => { const p = app.person(id); if (p) world?.toss(p.desk); },
  drawer: (open) => world?.drawer(open),
};

let world = null, renderer = null, studio, chat = null, screens = null, decor = null, walk = null;
const seated = new Map();   // desk -> what is drawn there
const faces = new Map();    // look -> portrait canvas
const cards = new Map();    // id -> roster parts
const tags = new Map();     // id -> name tag parts
const said = new Map();     // id -> { text, until } for bubbles after a reply

// Starting up

async function start() {
  try {
    world = await loadWorld('office.wasm');
    renderer = new Renderer($('view'), world);
    screens = new Screens(app, renderer);
  } catch (e) {
    // The team still works without the 3D view.
    world = renderer = null;
    document.body.classList.add('flat');
    note(`${e.message} You can still talk to everyone from the list.`, true);
  }
  chat = app.chat = new Chat(app, $('chat'));
  decor = app.decor = new Decor(app, { world, renderer, get studio() { return photographer(); } });
  walk = app.walk = new Walk(app, { world });
  await listen();
  receive();
  if (renderer) { controls(); requestAnimationFrame(frame); }
  if (!app.state.settings.welcomed) welcomeDialog(app);
}

// Opens the feed first and reads the state second, so nothing that happens in between is lost.
function listen() {
  return new Promise((ready) => {
    let early = [], live = false, feed = null, asked = 0, newest = null;
    const load = async () => {
      const mine = ++asked;
      live = false; early = [];
      // An answer can also break off halfway.
      const now = await fetch('/api/state').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // Somebody asked again in the meantime. That answer is newer, whichever comes first.
      if (mine !== asked) return newest;
      if (!now) { await new Promise((again) => setTimeout(again, 1000)); return mine === asked ? app.reload() : newest; }
      // The office came back with another version, and this page belongs to the one before.
      if (app.state && (app.state.version ?? '') !== (now.version ?? '')) { location.reload(); return; }
      take(now);
      live = true;
      for (const e of early) hear(e);
      $('closed').hidden = true;
      ready();
    };
    app.reload = () => (newest = load());
    const open = () => {
      feed = new EventSource('/api/feed');
      feed.onopen = app.reload;
      feed.onmessage = (m) => { const e = JSON.parse(m.data); if (live) hear(e); else early.push(e); };
      feed.onerror = () => { if (app.state) $('closed').hidden = false; };
    };
    open();
    // A browser opens a feed again that breaks off, but not one that it closed for good. It can do
    // that without saying so, and then the office would stand still.
    app.reopened = 0;
    setInterval(() => { if (feed.readyState === 2) { app.reopened++; open(); } }, 2000);
  });
}

// Whoever shows people's work has to look again.
function work(id) {
  screens?.touch(id);
  document.dispatchEvent(new CustomEvent('work', { detail: id }));
}

function hear(e) {
  const s = app.state;
  if (e.seq <= s.seq) return;
  s.seq = e.seq;
  if (e.kind === 'text') {
    app.status(e.who).draft += e.text;
    chat.draft(e.who);
    work(e.who);
  } else if (e.kind === 'fresh') {
    app.status(e.who).draft = '';
    chat.draft(e.who);
    work(e.who);
  } else if (e.kind === 'doing') {
    const st = app.status(e.who), before = st.doing;
    st.doing = e.doing; st.step = e.step; st.room = !!e.room;
    if (e.doing <= DOING.thinking) { st.draft = ''; st.steps = []; }
    if (e.doing === DOING.working && e.step && st.steps.at(-1) !== e.step) st.steps.push(e.step);
    show(e.who);
    chat.busy(e.who);
    work(e.who);
    if (e.doing >= DOING.ready && before < DOING.ready) knock(e.who);
  } else if (e.kind === 'line') {
    (s.chats[e.chat] ??= []).push(e.line);
    if (e.line.who !== 'you' && (e.line.who === e.chat || e.chat === 'all')) {
      app.status(e.line.who).draft = '';
      if (e.line.kind === 'say' || e.line.kind === 'pass') said.set(e.line.who, { text: e.line.text, until: performance.now() + 9000 });
    }
    if (e.chat === 'all') mark(e.line);
    if (e.line.who === 'you' && e.chat === app.open) walk.spoke(e.line.text);
    chat.line(e.chat, e.line);
    work(e.line.who);
  } else if (e.kind === 'cleared') {
    delete s.chats[e.who];
    chat.cleared(e.who);
    screens?.all();
  } else if (e.kind === 'plan') {
    cardsFly(s.plan, e.plan);
    s.plan = e.plan;
    card();
    chat.planned();
    screens?.touch();
    document.dispatchEvent(new CustomEvent('plan'));
  } else if (e.kind === 'run') {
    s.run = e.run;
    card();
    document.dispatchEvent(new CustomEvent('run'));
  } else if (e.kind === 'breaks') {
    Object.assign(s, { breaks: e.breaks, gauges: e.gauges, paying: !!e.paying });
    breakCard(app);
    for (const id of cards.keys()) show(id);
    chat.planned();
    screens?.all();
    document.dispatchEvent(new CustomEvent('run'));
  } else if (e.kind === 'on') {
    app.status(e.who).todo = e.todo;
    document.dispatchEvent(new CustomEvent('work', { detail: e.who }));
  } else if (e.kind === 'calendar') {
    s.calendar = e.calendar;
    screens?.calendar();
    dueCard(app);
    document.dispatchEvent(new CustomEvent('calendar'));
  } else if (e.kind === 'due') {
    // The page flies from the wall to whoever does it.
    const p = app.person(e.who);
    if (p) world?.due(p.desk);
  } else if (e.kind === 'past') {
    s.past = e.past;
    chat.strip();
  } else if (e.kind === 'visit') {
    const from = app.person(e.who), to = app.person(e.to);
    if (from && to) world?.visit(from.desk, to.desk);
  } else if (e.kind === 'meet') {
    if (s.meeting && !e.meeting && s.chats.all?.at(-1)?.kind === 'notes') knock('all');
    s.meeting = e.meeting;
    callIn();
    chat.meeting();
    for (const id of cards.keys()) show(id);
  } else if (e.kind === 'trial') {
    s.trial = e.trial;
    document.dispatchEvent(new CustomEvent('trial'));
  } else if (e.kind === 'papers') {
    s.papers = e.papers;
    desks();
    steps(app);
    document.dispatchEvent(new CustomEvent('papers'));
  } else if (e.kind === 'asks') {
    s.asks = e.asks;
    card();
    chat.planned();
    document.dispatchEvent(new CustomEvent('asks'));
  } else if (e.kind === 'account') {
    s.account = e.account;
    document.dispatchEvent(new CustomEvent('account'));
  } else if (e.kind === 'log') {
    s.log = [...s.log, e.entry].slice(-200);
  } else if (e.kind === 'book') {
    (s.notebooks ??= {})[e.who] = e.notes;
    document.dispatchEvent(new CustomEvent('notebook', { detail: e.who }));
  } else if (e.kind === 'spent') s.spent = e.spent;
  else if (e.kind === 'decor') decor.hear(e.decor);
  else if (e.kind === 'team') app.reload();
}

function take(s) {
  const first = !app.state;
  app.state = s;
  s.team = s.team.filter((p) => p.desk < DESKS);
  // An intern comes right after their mentor.
  const lead = (p) => s.team.find((m) => m.id === p.mentor)?.name ?? p.name;
  s.team.sort((a, b) => lead(a).localeCompare(lead(b)) || !!a.mentor - !!b.mentor);
  if (world) {
    const layout = layoutOf(s.settings.desks);
    world.arrange(layout);
    lights(world.plan(layout));
    decor.apply();
  }
  const here = new Set();
  for (const p of s.team) {
    here.add(p.desk);
    const look = JSON.stringify([p.id, dressed(p)]);
    if (seated.get(p.desk) !== look) {
      const known = [...seated.values()].some((v) => JSON.parse(v)[0] === p.id);
      seated.set(p.desk, look);
      world?.add(p.desk, dressed(p), !first && !known);
    }
    world?.doing(p.desk, seen(p.id));
  }
  for (const p of s.team) world?.mentor(p.desk, app.person(p.mentor)?.desk);
  for (const desk of seated.keys()) if (!here.has(desk)) { seated.delete(desk); world?.dismiss(desk); }
  world?.binders((s.about ? 1 : 0) + s.sops.length);
  callIn();
  if (first && s.meeting) for (const l of s.chats.all ?? []) if (l.id > s.meeting.from) mark(l);
  roster();
  desks();
  plate();
  if (app.open && app.open !== 'all' && !app.person(app.open)) chat.close();
  chat.refresh();
  screens?.all();
  steps(app);
  tellTime(app);
  dueCard(app);
  newsCard(app);
  breakCard(app);
  document.dispatchEvent(new CustomEvent('office', { detail: s }));
  document.dispatchEvent(new CustomEvent('trial'));
}

// An intern wears a backpack.
const dressed = (p) => (p.mentor ? { ...p.looks, wears: p.looks.wears | MENTOR_ONLY } : p.looks);

// Sends people to the meeting room, or back to their desks.
function callIn() { world?.meet((app.state.meeting?.who ?? []).map(app.person).filter(Boolean).map((p) => p.desk)); }

// New work lies on the desk of whoever made it until you look at it.
function desks() {
  for (const p of app.state.team) {
    const n = deskPapers(app, p.id).length, c = cards.get(p.id), t = tags.get(p.id);
    world?.papers(p.desk, n);
    for (const at of [c?.paper, t?.paper]) if (at) { at.hidden = !n; at.textContent = n; }
    if (c) c.paper.title = n === 1 ? 'A file for you on the desk' : `${n} files for you on the desk`;
  }
}

// Each thing said in the meeting leaves a note on the whiteboard.
function mark(l) {
  const p = app.person(l.who);
  if (p && app.state.meeting && (l.kind === 'say' || l.kind === 'notes')) world?.mark(p.desk);
}

// The list on the left

function roster() {
  const list = $('cards');
  card();
  for (const [id, c] of cards) if (!app.person(id)) { c.root.remove(); cards.delete(id); tags.get(id)?.root.remove(); tags.delete(id); }
  for (const p of app.state.team) {
    let c = cards.get(p.id);
    if (!c) {
      const pic = el('span', { class: 'pic' }), name = el('b'), role = el('i'), stamp = el('em'), paper = el('span', { class: 'lying', hidden: true });
      const button = el('button', { type: 'button', on: { click: () => chat.show(p.id) } }, pic, el('span', { class: 'who' }, name, role), stamp, paper);
      c = { root: el('li', { data: { id: p.id } }, button), button, pic, name, role, stamp, paper };
      cards.set(p.id, c);
      const tag = { name: el('b'), say: el('p'), paper: el('i', { class: 'lying', hidden: true, title: 'Look at what is on the desk', on: { click: (e) => { e.stopPropagation(); deskDialog(app, p.id); } } }) };
      tag.root = el('div', { class: 'tag', data: { id: p.id }, on: { click: () => chat.show(p.id) } }, tag.say, el('span', {}, tag.name, tag.paper));
      $('tags').append(tag.root);
      tags.set(p.id, tag);
    }
    c.pic.replaceChildren(face(p));
    c.name.textContent = tags.get(p.id).name.textContent = p.name;
    const mentor = app.person(p.mentor);
    c.role.textContent = mentor ? `${mentor.name}’s intern` : p.role;
    c.root.dataset.intern = !!mentor;
    list.append(c.root);
    show(p.id);
  }
}

// A card flies from the kanban board to whoever starts, and back when it waits for you. What comes
// from the calendar flies from there already.
function cardsFly(before, after) {
  for (const t of after) {
    const was = before.find((x) => x.id === t.id)?.state, p = app.person(t.who);
    if (!p || was === t.state) continue;
    if (t.state === 'doing' && was === 'todo' && !t.cal) world?.card(p.desk, false);
    if (was === 'doing' && (t.state === 'ready' || t.state === 'asks')) world?.card(p.desk, true);
  }
}

// The first card is the to-do list, with how much of it waits for you.
const todo = { count: el('span', { class: 'pic' }), text: el('i') };
todo.root = el('li', { class: 'list' }, el('button', { type: 'button', on: { click: () => planDialog(app) } }, todo.count, el('span', { class: 'who' }, el('b', {}, 'To do'), todo.text)));
function card() {
  const { open, yours, text } = planCard(app.state);
  todo.count.replaceChildren(open ? String(open) : icon('list'));
  todo.text.textContent = text;
  todo.root.dataset.yours = yours > 0;
  todo.root.dataset.run = !!app.state.run?.on;
  if (!todo.root.isConnected) $('cards').prepend(todo.root);
}

// A message from the computer itself, for when you are looking at something else. Only if you
// asked for it in Settings.
function knock(id) {
  if (localStorage.getItem('knock') !== 'yes' || !('Notification' in window) || Notification.permission !== 'granted' || document.hasFocus()) return;
  const p = app.person(id), st = p && app.status(id), last = app.state.chats[id]?.at(-1)?.text ?? '';
  if (id !== 'all' && !p) return;
  const title = !p ? 'The meeting is over' : waiting(app, id).length ? `${p.name} wants to change a file` : st.doing === DOING.asks ? `${p.name} needs your answer` : st.doing === DOING.stuck ? `${p.name} needs a look` : `${p.name} has an answer`;
  const n = new Notification(title, { body: p ? headOf((st.doing === DOING.asks && questionIn(last, app.state.settings.boss)) || last) : 'The notes are ready to read.', tag: id, icon: 'icon.svg' });
  n.onclick = () => { window.focus(); if (!$('dialog').open) chat.show(id); n.close(); };
}

// Somebody is at this computer: an open chat on a screen that nobody looks at is not read.
let touched = Date.now();
const here = () => !document.hidden && Date.now() - touched < 6e5;
for (const n of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(n, () => {
  const away = !here();
  touched = Date.now();
  if (away && app.open && app.state) { saw(app.open); show(app.open); }
}, { passive: true, capture: true });
// A job on the calendar goes on only while you look at what comes of it.
function saw(id) { for (const r of app.state.calendar.jobs) if (r.who === id && r.unseen) { r.unseen = 0; app.quiet('seen', { who: id }); return; } }

const WORDS = ['', 'Thinking', 'Working', 'Replying', 'Has an answer', 'Needs a look', 'Needs you', 'Coffee break'];
// What somebody is seen to do. Whoever has to wait for the AI plan has a coffee.
const seen = (id) => (breakOf(app, id) ? DOING.coffee : app.status(id).doing);

function show(id) {
  const c = cards.get(id), st = app.status(id);
  if (!c) return;
  const p = app.person(id), mine = app.open === id && here();
  if (mine && st.doing !== DOING.thinking) saw(id);
  if (mine && (st.doing === DOING.ready || st.doing === DOING.stuck)) { st.doing = 0; screens?.touch(id); app.quiet('seen', { who: id }); }
  const look = seen(id);
  c.stamp.textContent = WORDS[look] || (app.state.meeting?.who.includes(id) ? 'In a meeting' : '');
  c.root.dataset.doing = look;
  c.button.setAttribute('aria-current', app.open === id);
  c.button.title = st.step || '';
  world?.doing(p.desk, look);
  const waiting = app.state.team.filter((q) => [DOING.ready, DOING.asks].includes(app.status(q.id).doing)).length;
  document.title = `${waiting ? `(${waiting}) ` : ''}${officeName(app.state)}`;
}

function plate() {
  const s = app.state, b = $('brain');
  $('called').textContent = officeName(s);
  b.dataset.on = s.using !== 'practice';
  if (!s.settings.welcomed) { b.dataset.on = 'no'; b.textContent = 'Finish the set-up'; return; }
  b.textContent = !s.tools.looked && s.using === 'practice' ? 'Looking for your AI' : s.using === 'practice' ? (s.preview ? 'Preview. Get the real office' : 'Practice mode. Connect an AI') : `Using ${brainName(s.using)}`;
}

// People are drawn on a small canvas of their own, so that the office does not have to be drawn again
// after each of them. Without a graphics chip that takes long, and a page can show dozens.
function photographer() {
  if (renderer && studio === undefined) try { studio = new Renderer(el('canvas', {}), world, 640); } catch { studio = null; }
  return studio;
}

function face(p, size = 112) {
  const look = dressed(p), key = JSON.stringify(look);
  let master = faces.get(key);
  if (!master) {
    master = el('canvas', { width: 224, height: 224 });
    const back = BACKDROPS[(look.top + look.hair * 7 + look.keepsake * 3) % BACKDROPS.length];
    if (photographer()) {
      studio.portrait(master, look, back, { t: 1, tall: 0.72 });
    } else {
      const g = master.getContext('2d');
      g.fillStyle = `#${look.top.toString(16).padStart(6, '0')}`;
      g.fillRect(0, 0, 224, 224);
      g.fillStyle = '#fff';
      g.font = '600 112px "Barlow Condensed"';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((p.name ?? '?').slice(0, 1).toUpperCase(), 112, 118);
    }
    faces.set(key, master);
  }
  const c = el('canvas', { width: size, height: size, 'aria-hidden': 'true' });
  c.getContext('2d').drawImage(master, 0, 0, size, size);
  return c;
}

// Drawing

const glows = { level: new Float32Array(DESKS), at: new Float32Array(DESKS * 3) };
// The laptop screens light the desk they stand on.
function lights(plan) {
  for (let i = 0; i < DESKS; i++) {
    const [x, z, yaw, post, y] = plan.subarray(i * PLACE), along = post === POST.sofa || post === POST.bean ? -0.24 : 0.02;
    glows.at.set([x + Math.sin(yaw) * along, y + 0.02, z + Math.cos(yaw) * along], i * 3);
  }
}

const hour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
let last = 0, still = 0, drawn = false, cost = 0, before = 0;

function draw(dt) {
  if (!world) return;
  world.frame(dt, hour(), renderer.aspect);
  for (const p of app.state?.team ?? []) glows.level[p.desk] = { 1: 0.7, 2: 1, 3: 0.8 }[app.status(p.id).doing] ?? 0.45;
  for (let i = 0; i < DESKS; i++) if (!seated.has(i)) glows.level[i] = 0;
  renderer.draw(glows);
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last;
  // The first call after a drawing tells how long that drawing held things up. Without a graphics
  // chip it can be long, so the page then waits a while before the next one, and buttons stay quick.
  // One slow drawing alone does not count, as that also happens when you come back to the page.
  if (drawn) { cost = Math.min(ms, before, 600); before = ms; drawn = false; }
  if (cost > 90 && ms < cost * 3) return;
  // With reduced motion on, things jump to where they are going and the picture refreshes slowly.
  // Walking is moving, so while you do that they go as everybody else has them.
  const still_life = calm.matches && !walk.on;
  if (still_life && !app.preview && ms < 400) return;
  last = now;
  if (still_life) for (let i = 0; i < 24; i++) world.frame(0.1, hour(), renderer.aspect);
  decor.tick();
  screens.tick(now, cost > 90);
  // Last, because its canvas is in sight and the two above may have borrowed it.
  if (app.preview && photographer()) app.preview(studio, now / 1000);
  draw(Math.min(ms / 1000, 0.1));
  if (still > 20) renderer.pace(cost); else still++;
  drawn = true;
  label(now);
  decor.place();
  walk.tick();
  hover();
}

function label(now) {
  const a = world.anchors, w = innerWidth, h = innerHeight, left = narrow.matches ? -60 : 250;
  // Long bubbles only fit while few people speak at once, so of the finished ones only the newest shows.
  const newest = [...said].filter(([, l]) => l.until > now).sort((a, b) => b[1].until - a[1].until)[0]?.[0];
  const crowd = app.state.team.filter((p) => app.status(p.id).draft).length > 2;
  const spot = DESKS * 4, on = app.state.meeting;
  sign.hidden = app.open === 'all' || a[spot + 2] < 0;
  if (!sign.hidden) {
    sign.style.transform = `translate(${((a[spot] * 0.5 + 0.5) * w).toFixed(1)}px, ${((0.5 - a[spot + 1] * 0.5) * h).toFixed(1)}px)`;
    const text = !on ? 'Meeting room' : on.quick ? 'Meeting: one answer each' : on.writing ? 'Meeting: writing the notes' : `Meeting: round ${on.round} of ${on.rounds}`;
    if (sign.firstChild.textContent !== text) sign.firstChild.textContent = text;
    sign.dataset.on = !!on;
  }
  for (const p of app.state.team) {
    const t = tags.get(p.id), i = p.desk * 4, st = app.status(p.id);
    const x = (a[i] * 0.5 + 0.5) * w, y = (0.5 - a[i + 1] * 0.5) * h, far = a[i + 2];
    const off = far < 0 || !a[i + 3] || x < left || x > w + 60 || y < -20 || y > h + 60;
    t.root.hidden = off;
    if (off) continue;
    t.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    t.root.style.zIndex = Math.round(1000 - far * 10);
    const pause = breakOf(app, p.id);
    t.root.dataset.doing = pause ? DOING.coffee : st.doing;
    const done = said.get(p.id);
    let text = '';
    if (app.open !== p.id) {
      if (st.room && on?.writing && on.now.includes(p.id)) text = 'Writing the notes';
      else if (st.draft) text = crowd ? '…' : tail(st.draft);
      // The card in the corner says until when. Seven times the same bubble would only be in the way.
      else if (pause) text = '';
      else if (st.doing === DOING.working) text = st.step || 'Working';
      else if (st.doing === DOING.thinking) text = '…';
      else if (!crowd && p.id === newest) text = headOf(done.text);
      else if (st.doing === DOING.ready) text = '!';
      else if (st.doing === DOING.asks) text = waiting(app, p.id).length ? 'May I change this?' : 'I need your answer';
      else if (st.doing === DOING.stuck) text = '?';
    }
    if (t.text !== text) { t.text = text; t.say.textContent = text; t.say.hidden = !text; }
  }
}

const sign = el('div', { id: 'sign', hidden: true, on: { click: () => chat.show('all') } }, el('b'));
$('tags').append(sign);

const bare = (s) => chat.names(withoutHandoffs(s, app.state.settings.boss)).replace(/[*_`#>|]/g, '').replace(/\s+/g, ' ').trim();
const tail = (s) => { const t = bare(s.slice(-240)); return t.length > 64 ? `… ${t.slice(-64).replace(/^\S*\s/, '')}` : t || '…'; };
const headOf = (s) => { const t = bare(s.slice(0, 400)); return t.length > 84 ? `${t.slice(0, 84).replace(/\s\S*$/, '')} …` : t; };

// Moving round the room

let pointer = null, over = HIT.none, more = '';

function controls() {
  const v = $('view'), down = new Map();
  let moved = 0, gap = 0, held = false;
  const spot = (e) => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  v.addEventListener('pointerdown', (e) => {
    v.setPointerCapture(e.pointerId);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    if (down.size === 1) moved = 0; else decor.release();
    gap = 0;
    held = down.size === 1 && e.button === 0 && decor.grab(world.pick(...spot(e)), spot(e));
  });
  v.addEventListener('pointermove', (e) => {
    pointer = e.pointerType === 'mouse' ? spot(e) : null;
    const was = down.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    moved += Math.abs(dx) + Math.abs(dy);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    if (moved < 6) return;
    if (held) { decor.carry(spot(e)); return; }
    if (down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) world.zoom(gap / d);
      gap = d;
      world.pan(dx / innerHeight / 2, dy / innerHeight / 2);
    } else if (e.buttons & 2 || e.shiftKey) world.pan(dx / innerHeight, dy / innerHeight);
    else world.orbit(dx * 0.005, dy * 0.004);
    lost(true);
  });
  const up = (e) => {
    const was = down.delete(e.pointerId);
    if (held) { held = false; decor.release(); return; }
    if (was && e.type === 'pointerup' && moved < 6 && e.button === 0) press(world.pick(...spot(e)), spot(e));
  };
  v.addEventListener('pointerup', up);
  v.addEventListener('pointercancel', up);
  v.addEventListener('pointerleave', () => { pointer = null; });
  v.addEventListener('contextmenu', (e) => e.preventDefault());
  v.addEventListener('dblclick', () => { if (over === HIT.none && !walk.on) lost(false); });
  v.addEventListener('wheel', (e) => { e.preventDefault(); world.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); lost(true); }, { passive: false });
  addEventListener('resize', inset);
  inset();
}

const back = el('button', { type: 'button', id: 'back', hidden: true, on: { click: () => lost(false) } }, 'Back to the usual view');
$('bar').append(back);

const look = () => world?.focus(app.open === 'all' ? HIT.table : app.open ? app.person(app.open).desk : null);

// Shows a way back once someone has moved the camera, or takes it.
function lost(yes) {
  back.hidden = !yes;
  if (!yes) { if (walk.on) world.youTrail(); else look(); }
}

// Whose desk or screen the pointer is on.
const atDesk = (hit) => { const desk = hit >= HIT.screen && hit < HIT.screen + DESKS * 2 ? (hit - HIT.screen) % DESKS : hit; return app.state.team.find((q) => q.desk === desk); };

const atPaper = (hit) => hit >= HIT.paper && hit < HIT.paper + DESKS && app.state.team.find((q) => q.desk === hit - HIT.paper);

function press(hit, at) {
  if (decor.open) { decor.choose(null); return; }
  if (walk.on && walk.press(hit, at)) return;
  const p = atDesk(hit);
  if (hit < DESKS) { if (p) chat.show(p.id); }
  else if (hit >= HIT.screen && hit < HIT.screen + DESKS * 2) { if (p) screenDialog(app, p.id, { wall: hit >= HIT.screen + DESKS }); else hire(hit - HIT.screen - DESKS); }
  else if (hit === HIT.wall) screensDialog(app);
  else if (hit === HIT.plan) planDialog(app, 'board');
  else if (hit >= HIT.freeDesk && hit < HIT.freeDesk + DESKS) hire(hit - HIT.freeDesk);
  else if (hit === HIT.table) chat.show('all');
  else if (hit === HIT.board) boardDialog(app);
  else if (hit === HIT.shelf) handbookDialog(app);
  else if (hit === HIT.cabinet) cabinetDialog(app);
  else if (hit === HIT.page) calendarDialog(app);
  else if (hit >= HIT.paper) { const q = atPaper(hit); if (q) deskDialog(app, q.id); }
  else if (hit >= HIT.thing) decor.press(hit);
}

const hint = el('div', { id: 'hint', hidden: true });
document.body.append(hint);

function hover() {
  let hit = pointer ? world.pick(...pointer) : HIT.none;
  const sheet = !decor.open && atPaper(hit);
  const extra = sheet ? onDesk(sheet) : (walk.on && walk.words(hit)) ?? (decor.open || hit >= HIT.thing ? decor.hint(hit) : '');
  // While you decorate, only things can be taken hold of. A rug does nothing at other times.
  if ((decor.open || hit >= HIT.thing) && !extra) hit = HIT.none;
  if (hit !== over || extra !== more) {
    over = hit; more = extra;
    const p = atDesk(hit), free = hit >= HIT.screen + DESKS && hit < HIT.screen + DESKS * 2 || hit >= HIT.freeDesk && hit < HIT.freeDesk + DESKS;
    const text = p ? (hit < DESKS ? `Talk to ${p.name}` : `Watch ${p.name}’s screen`) : free ? 'Free desk: add a co-worker'
      : { [HIT.table]: 'Meeting room', [HIT.board]: 'Notice board', [HIT.shelf]: 'Company handbook', [HIT.cabinet]: 'Filing cabinet', [HIT.page]: 'Calendar', [HIT.wall]: 'All screens', [HIT.plan]: 'Kanban board' }[hit] ?? extra;
    hint.textContent = text;
    hint.hidden = !text;
    $('view').style.cursor = !text ? '' : decor.open ? 'grab' : 'pointer';
  }
  if (!hint.hidden && pointer) hint.style.transform = `translate(${(pointer[0] + 1) / 2 * innerWidth + 14}px, ${(1 - pointer[1]) / 2 * innerHeight + 16}px)`;
}

const onDesk = (p) => { const all = deskPapers(app, p.id); return all.length === 1 ? `Look at ${nameOf(all[0])}` : all.length ? `Look at ${all.length} files from ${p.name}` : ''; };

// Handing something over

// Puts a file in the shared folder. Gives the name it got there, or nothing if that failed.
async function put(file) {
  try {
    if (file.size > MOST) throw new Error(`${file.name} is larger than 25 MB. Put it in the shared folder yourself, and say its name.`);
    file = await ready(file);
    const reply = await fetch('/api/give', { method: 'POST', headers: { 'X-Office': '1', 'X-Name': encodeURIComponent(file.name), 'Content-Type': 'application/octet-stream' }, body: file }).catch(() => null);
    if (!reply) throw new Error(`${file.name} did not arrive. Is AI Desk still running?`);
    if (!reply.ok) throw new Error(await reply.text() || `${file.name} did not arrive.`);
    return await reply.json();
  } catch (e) { note(e.message, true); return null; }
}

// A file that is dragged over the office goes to the person under it, in the room or in the list.
function receive() {
  let on = null;
  const files = (e) => e.dataTransfer?.types.includes('Files');
  const under = (e) => {
    if ($('dialog').open || decor.open) return null;
    const at = e.target.closest?.('.tag, #cards li, #view'), id = at?.dataset.id;
    if (id) return app.person(id);
    if (at?.id !== 'view' || !world) return null;
    const hit = world.pick(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
    return atDesk(hit) ?? atPaper(hit) ?? null;
  };
  const mark = (p, e) => {
    if (p !== on) { cards.get(on?.id)?.root.classList.remove('drop'); on = p; cards.get(p?.id)?.root.classList.add('drop'); }
    drop.hidden = !e || !!e.target.closest?.('#chat') || $('dialog').open;
    if (drop.hidden) return;
    drop.textContent = p ? `Drop it here for ${p.name}` : 'Drop it on somebody';
    drop.classList.toggle('on', !!p);
    drop.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
  };
  // A browser opens a file that lands beside the mark, and the office would be gone.
  document.addEventListener('dragover', (e) => { if (!files(e)) return; e.preventDefault(); const p = under(e); if (!e.target.closest?.('#chat')) e.dataTransfer.dropEffect = p ? 'copy' : 'none'; mark(p, e); });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) mark(null, null); });
  document.addEventListener('drop', (e) => {
    if (!files(e)) return;
    e.preventDefault();
    const p = under(e);
    mark(null, null);
    if (!p || e.target.closest?.('#chat')) return;
    const got = droppedFiles(app, e.dataTransfer);
    if (!got.length) return;
    app.caught(p.id);
    chat.show(p.id);
    chat.hold(got);
  });
}
const drop = el('div', { id: 'drop', hidden: true });
document.body.append(drop);

// Slides the office out from under the panels.
export function inset() {
  if (!world) return;
  const w = innerWidth, h = innerHeight, panel = app.open || decor.open ? $(app.open ? 'chat' : 'decor').getBoundingClientRect() : null;
  // The card of a pet covers the floor in front of it.
  const card = decor.pet ? (h - $('pet').getBoundingClientRect().top) / h : walk.on ? 120 / h : 0;
  if (narrow.matches) { world.inset(0, panel ? (h - panel.top) / h - 0.1 : card ? card * 0.8 : -0.02, 1); return; }
  const left = $('rack').getBoundingClientRect().right, right = panel ? w - panel.left : 0;
  world.inset((left - right) / w, card ? card * 0.8 : 0.02, (w - left - right) / w);
}
app.moved = () => {
  // A chat takes the place of the Decorate panel, and takes you away from a pet.
  if (app.open && (decor.close() || decor.leave())) return;
  back.hidden = true;
  inset();
  look();
  if (app.open) saw(app.open);
  for (const id of cards.keys()) show(id);
};

// Windows and messages

let ending = null;

function dialog(build, { wide = false, closed } = {}) {
  const d = $('dialog');
  closeCard();
  ending?.();
  d.className = wide === true ? 'wide' : wide || '';
  const shut = () => d.close();
  const told = d.contains(noteBox) && noteBox.className;
  d.replaceChildren(build(shut), el('button', { type: 'button', class: 'shut', 'aria-label': 'Close', on: { click: shut } }, icon('close')), ...(told ? [noteBox] : []));
  ending = () => { ending = null; app.preview = null; closed?.(); };
  d.onclose = () => { document.body.append(noteBox); ending?.(); };
  if (!d.open) d.showModal();
  // Start at the heading, so that nothing looks pressed and a phone keeps its keyboard down.
  const top = d.querySelector('[autofocus]') ?? d.querySelector('h2');
  if (top.tagName === 'H2') top.tabIndex = -1;
  top.focus({ preventScroll: true });
  d.scrollTop = 0;
  return d;
}

function hire(desk) {
  if (app.state.team.length >= DESKS) { note('All twelve desks are taken. Someone has to leave first.', true); return; }
  hireDialog(app, { desk: typeof desk === 'number' ? desk : undefined });
}
function connect() { settingsDialog(app); }
function settings() { settingsDialog(app); }

// A short message at the top. An open window lies over everything else, so the message goes into it.
// `more` is a button with what it does, such as Undo.
let hush = 0;
const noteBox = $('note');
function note(text, bad = false, more) {
  const n = noteBox, d = $('dialog'), home = d.open ? d : document.body;
  if (n.parentElement !== home) home.append(n);
  const gone = () => { n.className = ''; };
  n.replaceChildren(text, ...(more ? [el('button', { type: 'button', on: { click: () => { gone(); more[1](); } } }, more[0])] : []));
  n.className = bad ? 'on bad' : 'on';
  clearTimeout(hush);
  hush = setTimeout(gone, (more ? 9000 : 3500) + text.length * 45);
}

$('brain').addEventListener('click', () => { if (app.state.settings.welcomed) settings(); else welcomeDialog(app); });
// Opens a part of the office, for the buttons and for people who speak.
function go(what) {
  if (what === 'job') jobDialog(app);
  if (what === 'files') cabinetDialog(app);
  if (what === 'talk') talk(app);
  if (what === 'meet') chat.show('all');
  if (what === 'hire') hire();
  if (what === 'intern') askForIntern(app);
  if (what === 'book') handbookDialog(app);
  if (what === 'sop') sopDialog(app);
  if (what === 'board') boardDialog(app);
  if (what === 'plan') planDialog(app);
  if (what === 'kanban') planDialog(app, 'board');
  if (what === 'run') { planDialog(app, 'board'); if (!app.state.run?.on) document.querySelector('#dialog .rungo').click(); }
  if (what === 'calendar') calendarDialog(app);
  if (what === 'asks') asksDialog(app);
  if (what === 'screens') screensDialog(app);
  if (what === 'settings') settings();
  if (what === 'names') namesDialog(app);
  if (what === 'decorate') decor.show();
  if (what === 'walk') walk.start();
  if (what === 'stay') walk.stop();
  if (what === 'voice') voiceDialog(app);
  if (what === 'folder') {
    if (app.state.preview) note('The preview has no shared folder.');
    else { app.quiet('folder'); note(`Opening ${app.state.folder}`); }
  }
}
// What does not fit along the bottom is behind "More".
const extras = (open) => { $('extras').classList.toggle('on', open); $('more').setAttribute('aria-expanded', open); };
$('more').addEventListener('click', () => extras($('more').getAttribute('aria-expanded') !== 'true'));
document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#more, #extras')) extras(false); });
$('bar').addEventListener('click', (e) => { const what = e.target.closest('button')?.dataset.do; if (what) { extras(false); go(what); } });
$('bar').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('extras').classList.contains('on')) { e.stopPropagation(); extras(false); $('more').focus(); } });
$('called').addEventListener('click', () => { if (app.state) namesDialog(app, { id: 'office' }); });
document.addEventListener('opened', () => did(app, 'opened'));
addEventListener('keydown', (e) => {
  if ($('dialog').open || decor?.key(e) || e.key !== 'Escape' || closeCard()) return;
  if (app.open) chat.close(); else if (decor.chosen) decor.choose(null); else if (!decor.leave() && !decor.close()) walk?.stop();
});
setInterval(() => { if (app.state) tellTime(app); }, 6e5);
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.state) tellTime(app); if (app.open && app.open !== 'all') show(app.open); });

start();
