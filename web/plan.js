// The to-do list: what meetings decided and what you write down yourself. You start the jobs, the
// team does them, and you tick them off. Nobody ticks off their own work. The same jobs can be looked
// at as a list or as a kanban board, which is in `kanban.js`.
import { el, icon, prose, questionIn } from './kit.js';
import { DOING } from './world.js';
import { boardView } from './kanban.js';
import { asksBar, asksDialog, asksLine, changeDialog, ofJob, waiting } from './change.js';
import { badges, breakOf, breakWords, removeCards, runPanel, verdict } from './run.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// What waits for you comes first, because nothing happens there without you.
const GROUPS = [
  { id: 'yours', name: 'Waiting for you', of: (t) => t.state === 'asks' || t.state === 'ready' },
  { id: 'todo', name: 'Not started', of: (t) => t.state === 'todo' },
  { id: 'doing', name: 'Being done', of: (t) => t.state === 'doing' },
  { id: 'done', name: 'Done', of: (t) => t.state === 'done' },
];

// The numbers on the card above the team.
export function planCard(s) {
  const n = Object.fromEntries(GROUPS.map((g) => [g.id, s.plan.filter(g.of).length]));
  const open = n.yours + n.todo + n.doing, asks = waiting({ state: s }).length;
  return { open, yours: n.yours + asks, text: asks ? `${plural(asks, 'change')} for your yes` : n.yours ? `${n.yours} ${n.yours === 1 ? 'needs' : 'need'} you` : s.run?.on ? 'Working by itself' : n.doing ? `${n.doing} being done` : n.todo ? `${n.todo} to start` : 'Nothing open' };
}

// What `ids` take from the AI plan, in words.
export function cost(app, todos) {
  const paid = todos.filter((t) => ['claude', 'chatgpt'].includes(app.state.brains[t.who])).length;
  return paid ? `Takes at least ${plural(paid, 'answer')} from your AI plan, and more if they hand work on.` : '';
}

// A place to answer a question that a meeting left open. The answer goes with the notes, so the
// whole team knows it, and it takes nothing from the AI plan.
export function answerBox(app, t) {
  const box = el('input', { type: 'text', placeholder: 'Your answer', 'aria-label': `Your answer to: ${t.text}`, maxLength: 1000 });
  return el('form', { class: 'answer', on: { submit: async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!box.value.trim()) { box.focus(); return; }
    try { await app.call('todo', { act: 'answer', ids: [t.id], text: box.value.trim() }); } catch { return; }
    app.note('The whole team knows it now.');
  } } }, box, el('button', { type: 'submit' }, 'Tell the team'));
}

// Starting what a meeting decided without waiting for you.
export const autoTick = (app) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: app.state.settings.auto, on: { change: (e) => app.quiet('settings', { ...app.state.settings, auto: e.target.checked }) } }),
  el('span', {}, el('b', {}, 'Start the work from a meeting by itself'), 'Off, the jobs wait here until you start them. On, the team begins as soon as the notes are written, which uses up your AI plan faster. The daily limit in Settings still counts.'));

// A list of the team to choose from. `nobody` is what it says while nobody has the job.
export const people = (app, now, changed, nobody) => el('select', { 'aria-label': 'Who does it', on: { change: (e) => changed?.(e.target.value) } },
  nobody ? el('option', { value: '', selected: !app.person(now) }, nobody) : !app.person(now) && el('option', { value: '', selected: true, disabled: true }, 'Who does it?'),
  app.state.team.map((p) => el('option', { value: p.id, selected: p.id === now }, p.name)));

const VIEWS = [['board', 'Board', 'Kanban board'], ['list', 'List', 'To do']];
const views = (app, now) => el('div', { class: 'views', role: 'group', 'aria-label': 'Show it as' }, VIEWS.map(([id, name]) => el('button', { type: 'button', 'aria-pressed': String(id === now), on: { click: () => { if (id !== now) planDialog(app, id); } } }, name)));

// The jobs, as you looked at them last, or as `view` says: `board` or `list`.
export function planDialog(app, view) {
  const now = view ?? localStorage.getItem('plan') ?? 'board';
  localStorage.setItem('plan', now);
  if (now === 'list') listDialog(app); else kanbanDialog(app);
}

function kanbanDialog(app) {
  let board = null;
  const on = { asks: () => board.paint(), plan: () => board.plan(), office: () => board.paint(), work: () => board.live(), run: () => board.paint() };
  const closed = () => { for (const [n, fn] of Object.entries(on)) document.removeEventListener(n, fn); board.close(); };
  app.dialog((close) => {
    board = boardView(app, close);
    board.paint();
    return el('div', { class: 'sheet board' }, el('div', { class: 'kbtop' }, el('h2', {}, 'Kanban board'), views(app, 'board'), el('p', {}, board.hint), board.button), asksBar(app), board.node);
  }, { wide: 'kanban', closed });
  for (const [n, fn] of Object.entries(on)) document.addEventListener(n, fn);
}

function listDialog(app) {
  const s = () => app.state, act = (what, t, more) => app.quiet('todo', { act: what, ids: [t.id], ...more }), run = runPanel(app);
  const drop = (t) => removeCards(app, [t.id]).catch(() => {});
  const list = el('div', { class: 'groups' }), rows = new Map();
  let shut = null, late = s().plan.filter((t) => t.state === 'done').length > 0 && s().plan.every((t) => t.state === 'done');

  const go = (t) => { shut(); app.chat.show(t.who); };

  function row(t) {
    const p = app.known(t.who), here = !!app.person(t.who), you = t.who === 'you';
    const b = (text, fn, kind = '') => el('button', { type: 'button', class: kind, on: { click: fn } }, text);
    const asks = t.state === 'asks' && !you ? (s().chats[t.who] ?? []).filter((l) => l.who === t.who).map((l) => questionIn(l.text, s().settings.boss)).filter(Boolean).at(-1) : '';
    const by = you && app.known(t.by)?.name;
    const tick = b('Tick off', () => act('done', t));
    const buttons = {
      asks: you ? [b('No answer needed', () => act('done', t), 'link')] : [b('Answer', () => go(t), 'go'), tick],
      ready: [b('Look at it', () => go(t), 'go'), tick],
      todo: [here && b('Start', (e) => { e.target.disabled = true; app.call('todo', { act: 'start', ids: [t.id] }).catch(() => { e.target.disabled = false; }); }, 'go'), people(app, t.who, (who) => act('give', t, { who }), t.who ? '' : 'Nobody yet'), b('Remove', () => drop(t), 'link')],
      doing: [b('See how it goes', () => go(t))],
      done: [b('Put it back', () => act('open', t), 'link'), b('Remove', () => drop(t), 'link')],
    }[t.state];
    return el('li', { data: { state: t.state } },
      p ? app.face(p, 88) : el('span', { class: t.who ? 'mark' : 'mark free' }, you ? '?' : ''),
      el('div', {},
        el('b', {}, you ? `A question for you${by ? `, from ${by}` : ''}` : `${p?.name ?? (t.who || 'Nobody yet')}${here || !t.who ? '' : ' has left'}`,
          t.state === 'asks' && !you && el('em', {}, 'needs your answer'), t.state === 'ready' && el('em', { class: 'good' }, 'has finished')),
        prose(app.chat.names(t.text)), asks && el('p', { class: 'asks' }, asks), t.from && el('i', {}, `From the meeting: ${t.from}`), t.cal > 0 && el('i', {}, 'From the calendar'), badges(t), verdict(app, t, false), asksLine(app, t),
        you && t.state === 'asks' && answerBox(app, t)),
      el('div', { class: 'acts' }, buttons));
  }

  function paint() {
    run.paint();
    const seen = new Set(), at = document.activeElement;
    const part = (g) => {
      const todos = s().plan.filter(g.of);
      if (!todos.length) return null;
      const body = el('ul', { class: 'jobs' }, todos.map((t) => {
        // What has not changed stays as it is, with anything you were typing in it.
        const key = JSON.stringify([t, app.known(t.who)?.name, !!app.person(t.who), t.state === 'asks' && s().chats[t.who]?.at(-1)?.id, t.state === 'todo' && s().team.map((p) => p.id), ofJob(app, t).length]);
        if (!rows.has(key)) rows.set(key, row(t));
        seen.add(key);
        return rows.get(key);
      }));
      const ready = todos.filter((t) => app.person(t.who));
      if (g.id === 'done') return el('details', { class: 'group', open: late, on: { toggle: (e) => { late = e.target.open; } } }, el('summary', {}, `Done (${todos.length})`), body);
      return el('section', { class: 'group', data: { id: g.id } },
        el('div', { class: 'top' }, el('h3', {}, g.name, el('span', {}, todos.length)),
          g.id === 'todo' && ready.length > 1 && el('button', { type: 'button', on: { click: () => app.quiet('todo', { act: 'start', ids: ready.map((t) => t.id) }) } }, `Start all ${ready.length}`)),
        g.id === 'todo' && cost(app, ready) && el('small', {}, cost(app, ready)), body);
    };
    const parts = GROUPS.map(part).filter(Boolean);
    list.replaceChildren(...(parts.length ? parts : [el('p', { class: 'lead' }, 'Nothing on the list. After a meeting, the jobs that were given out land here by themselves. You can also write one down.')]));
    for (const key of rows.keys()) if (!seen.has(key)) rows.delete(key);
    if (at !== document.activeElement && at?.isConnected) at.focus();
  }

  const what = el('textarea', { rows: 1, placeholder: 'Write a text for the shop window', maxLength: 8000, 'aria-label': 'What has to be done', on: { keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } } } });
  const who = people(app, '');
  const add = el('form', { class: 'addjob', on: { submit: async (e) => {
    e.preventDefault();
    if (!what.value.trim()) { what.focus(); return; }
    if (!who.value) { app.note('Choose who does it.', true); who.focus(); return; }
    try { await app.call('todo', { act: 'add', ids: [], who: who.value, text: what.value.trim() }); } catch { return; }
    what.value = '';
    what.focus();
  } } }, what, who, el('button', { type: 'submit' }, icon('plus'), 'Add'));

  const heard = () => { if (list.isConnected) paint(); else for (const n of ['plan', 'office', 'run', 'asks']) document.removeEventListener(n, heard); };
  app.dialog((close) => {
    shut = close;
    paint();
    return el('div', { class: 'sheet todo' }, el('div', { class: 'kbtop' }, el('h2', {}, 'To do'), views(app, 'list'), run.button), asksBar(app), run.node, add, el('button', { type: 'button', class: 'link lone', on: { click: () => app.go('calendar') } }, icon('date'), 'Something for every week, or for later? Put it on the calendar'), list,
      autoTick(app));
  }, { wide: true });
  for (const n of ['plan', 'office', 'run', 'asks']) document.addEventListener(n, heard);
}

// In someone's chat: the job from the list that is about them, and what you can do with it.
export function jobStrip(app, id) {
  const p = app.person(id), mine = app.state.plan.filter((t) => t.who === id && t.state !== 'done');
  const t = ['asks', 'ready', 'doing', 'todo'].map((state) => mine.find((x) => x.state === state)).find(Boolean);
  const more = mine.length > 1 && el('button', { type: 'button', class: 'link', on: { click: () => planDialog(app) } }, `${mine.length - 1} more`);
  const strip = (title, text, ...rest) => el('div', { class: 'floor job', title: text }, el('p', {}, el('b', {}, title), el('span', {}, text)), more, rest);
  const b = (text, body, kind = '') => el('button', { type: 'button', class: kind, on: { click: (e) => { e.target.disabled = true; app.call('todo', body).catch(() => { e.target.disabled = false; }); } } }, text);
  const words = t && app.chat.names(t.text).replace(/^./, (c) => c.toUpperCase());
  const off = breakOf(app, id);
  if (off) return strip(breakWords(off), off.over ? 'Say when the team may go on.' : 'What you write now waits on their desk.', el('button', { type: 'button', on: { click: () => app.quiet('run', { act: 'wake' }) } }, off.over ? 'Go on' : 'Try now'));
  const own = waiting(app, id);
  if (own.length) return strip(`${p.name} wants to change ${own.length === 1 ? own[0].path : `${own.length} files`}`, own.length === 1 ? 'The file stays as it is until you say yes.' : 'The files stay as they are until you say yes.', el('button', { type: 'button', class: 'go', on: { click: () => (own.length === 1 ? changeDialog(app, own[0].id) : asksDialog(app)) } }, own.length === 1 ? 'See the change' : 'See them'));
  if (app.status(id).doing === DOING.asks) return strip(`${p.name} is waiting for your answer`, t?.state === 'asks' ? words : 'Write it below.', b('No answer needed', { act: 'leave', who: id }));
  if (t?.state === 'ready') return strip(`${p.name} has finished this`, words, b('Tick off', { act: 'done', ids: [t.id] }, 'go'));
  if (t?.state === 'doing') return strip('Working on', words);
  if (t?.state === 'todo') return strip('On the to-do list', words, b('Start', { act: 'start', ids: [t.id] }, 'go'));
  return null;
}
