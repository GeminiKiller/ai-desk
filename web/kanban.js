// The kanban board: the jobs of the to-do list as cards in four columns. You drag a card to start a
// job, to stop it, to tick it off or to give it to somebody, and each of these has a button too.
// While you drag, every column says what a drop there does, before anything happens.
import { el, icon, prose, plain, questionIn } from './kit.js';
import { DOING } from './world.js';
import { cost, answerBox, autoTick, people } from './plan.js';
import { workOf } from './screens.js';
import { asksLine, ofJob } from './change.js';
import { badges, breakOf, breakWords, checkerOf, removeCards, runPanel, verdict, whenFields } from './run.js';

const finger = matchMedia('(pointer: coarse)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const MOST = 30;

export const COLUMNS = [
  { id: 'todo', name: 'Not started', none: 'Write the first card above. After a meeting, the jobs that were given out land here by themselves.' },
  { id: 'doing', name: 'Being done', none: 'Put a card here, and the work starts.' },
  { id: 'yours', name: 'Waiting for you', none: 'Cards come here by themselves, when someone has a question or has finished.' },
  { id: 'done', name: 'Done', none: 'Put a card here once you are happy with the work.' },
];
export const columnOf = (t) => (t.state === 'asks' || t.state === 'ready' ? 'yours' : t.state);

// What is in a column, in the order it has there: as you put it, the longest first, or the newest first.
export function cardsIn(plan, id) {
  const own = plan.filter((t) => columnOf(t) === id), age = (t) => t.moved || 0;
  if (id === 'todo') return own;
  if (id === 'done') return own.map((t, i) => [t, i]).sort(([a, i], [b, k]) => age(b) - age(a) || k - i).map(([t]) => t);
  return own.sort((a, b) => (b.state === 'asks') - (a.state === 'asks') || age(a) - age(b));
}

const since = (at) => {
  if (!at) return '';
  const min = Math.floor((Date.now() - at) / 60000), d = new Date(at), today = d.toDateString() === new Date().toDateString();
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : today ? `at ${d.toLocaleTimeString([], { timeStyle: 'short' })}` : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

const nameIn = (app, t) => (t.who === 'you' ? 'You' : app.known(t.who)?.name ?? (t.who || 'Nobody yet'));

// What a drop in column `to` does, and whether it can be done at all.
export function may(app, t, to) {
  const from = columnOf(t), here = app.person(t.who), yes = (say) => ({ ok: true, say }), no = (say) => ({ ok: false, say });
  if (from === to) return to === 'todo' ? yes('Drop it where you want it') : no('It is here already');
  if (t.who === 'you' && to !== 'done' && to !== 'yours') return no('This is a question for you, so there is no work to start');
  if (to === 'yours') return t.who === 'you' ? yes('Drop to open the question again') : no('Cards come here by themselves, when someone needs you');
  if (to === 'done') return from === 'doing' ? no('Not finished yet. It goes to “Waiting for you” first') : yes(from === 'todo' ? 'Drop to tick it off without doing it' : 'Drop to tick it off');
  if (to === 'todo') return yes(from === 'doing' ? `Drop to stop ${here?.name ?? 'the work'}` : 'Drop to put it back. Nothing starts');
  return yes(`${here ? `Drop, and ${here.name} ${from === 'todo' ? 'starts' : 'does it again'}.` : 'Drop, and choose who does it.'} ${cost(app, [t])}`.trim());
}

// How a job goes that somebody is busy with.
function going(app, t) {
  const on = app.state.team.filter((p) => app.status(p.id).todo === t.id), own = on.find((p) => p.id === t.who), p = own ?? on[0];
  const off = breakOf(app, (p ?? app.person(t.who))?.id), c = t.checker && t.checker !== t.who && app.person(t.checker);
  if (off) return breakWords(off);
  if (!p) return c && app.status(t.who).doing !== DOING.thinking ? `Waits for ${c.name} to check it` : 'Next in line';
  if (c && p === c) return `${c.name} checks it ...`;
  const w = workOf(app, p), words = w.word === 'Working' && w.steps.length ? w.steps.at(-1) : w.word;
  return `${own ? (t.again ? `Puts right what ${c?.name ?? 'the check'} found: ` : '') : `${p.name} helps: `}${words} ...`;
}

export function boardView(app, leave) {
  const s = () => app.state, nodes = new Map();
  let only = '', open = 0, asking = 0, held = null, late = false, all = false, clearing = false, typed = null, heard = () => {};
  const call = (act, t, more) => app.call('todo', { act, ids: [t.id], ...more });
  const go = (t) => { leave(); app.chat.show(t.who); };
  const button = (text, fn, kind = '', f = text) => el('button', { type: 'button', class: kind, data: { f }, on: { click: (e) => fn(e) } }, text);
  // A button that cannot be pressed twice while the office thinks about it. It is not switched off,
  // because then the keyboard would lose its place.
  const does = (text, fn, kind) => button(text, async (e) => { const b = e.currentTarget; if (b.ariaBusy) return; b.ariaBusy = 'true'; try { await fn(); } catch { /* the office has said why */ } b.ariaBusy = null; }, kind);

  const start = async (t) => {
    if (!app.person(t.who)) { asking = open = t.id; paint(); return; }
    if (t.state !== 'todo') await call('open', t);
    await call('start', t);
  };

  function inside(t) {
    const here = !!app.person(t.who), you = t.who === 'you', drop = does('Remove', () => { typed = null; open = 0; return removeCards(app, [t.id]); }, 'link');
    if (t.state === 'todo') {
      const box = el('textarea', { value: t.text, rows: 2, maxLength: 8000, 'aria-label': 'What has to be done', data: { f: 'text' }, on: { input: () => { save.hidden = box.value.trim() === t.text; } } });
      const keep = async () => { if (box.value.trim() !== t.text) await call('edit', t, { text: box.value.trim() }); };
      const save = does('Save', keep); save.hidden = true;
      typed = { id: t.id, keep };
      const who = people(app, t.who, async (to) => { await keep(); app.quiet('todo', { act: 'give', ids: [t.id], who: to }); }, 'Nobody yet');
      who.dataset.f = 'who';
      const first = s().plan.find((x) => x.state === 'todo');
      return [asking === t.id
        ? el('div', { class: 'kbpick' }, el('div', { class: 'kbtext' }, prose(app.chat.names(t.text))), el('b', {}, 'Who does it?'), el('div', {}, s().team.map((p) => el('button', { type: 'button', title: p.name, on: { click: async () => { asking = open = 0; try { await call('give', t, { who: p.id }); await call('start', t); } catch { /* the office has said why */ } } } }, app.face(p, 88), el('span', {}, p.name)))))
        : [el('label', {}, el('span', {}, 'What'), box), el('label', {}, el('span', {}, 'Who'), who), whenFields(app, t)],
      el('div', { class: 'kbacts' }, asking !== t.id && does('Start', async () => { await keep(); await start(t); }, 'go'), save, first && first.id !== t.id && does('To the top', async () => { await keep(); await app.call('todo', { act: 'place', ids: [t.id, first.id] }); }, 'link'), drop)];
    }
    const talk = here && button('Open the chat', () => go(t), 'link'), c = app.person(s().run?.checker) && s().run.checker !== t.who ? app.person(s().run.checker) : checkerOf(app, t.who);
    if (t.state === 'doing') return [el('div', { class: 'kbacts' }, does('Stop', () => call('stop', t)), talk)];
    if (t.state === 'done') return [el('div', { class: 'kbacts' }, does('Put it back', () => call('open', t)), talk, drop)];
    return [el('div', { class: 'kbacts' }, !you && does('Put it back', () => call('open', t), 'link'), t.state === 'ready' && here && c && does(`Let ${c.name} check it${t.verdict || t.fine ? ' again' : ''}`, () => call('check', t, { who: c.id })), t.state === 'ready' && here && does('Do it again', () => start(t), 'link'), drop)];
  }

  function card(t) {
    const p = app.known(t.who), you = t.who === 'you', up = open === t.id, by = you && app.known(t.by)?.name;
    const question = t.state === 'asks' && !you ? (s().chats[t.who] ?? []).filter((l) => l.who === t.who).map((l) => questionIn(l.text, s().settings.boss)).filter(Boolean).at(-1) : '';
    const note = [t.from && `From the meeting: ${t.from}`, t.cal > 0 && 'From the calendar', t.state !== 'todo' && since(t.moved)].filter(Boolean).join(' · ');
    const acts = up && t.state === 'todo' ? [] : t.state === 'todo' ? [does('Start', () => start(t), 'go')]
      : t.state === 'asks' ? [you ? does('No answer needed', () => call('done', t), 'link') : button('Answer', () => go(t), 'go'), !you && does('Tick off', () => call('done', t))]
        : t.state === 'ready' ? [button('Look at it', () => go(t), 'go'), does('Tick off', () => call('done', t))] : [];
    return el('li', { class: 'kbcard', data: { id: t.id, state: t.state, open: up } },
      el('button', { type: 'button', class: 'kblook', 'aria-expanded': String(up), title: up ? 'Close the card' : 'Open the card', data: { f: 'look' }, on: { click: () => turn(t.id) } },
        el('span', { class: 'kbhead' }, p && !you ? app.face(p, 88) : el('i', { class: you ? 'mark asked' : 'mark' }, you ? '?' : ''),
          el('b', {}, you ? `A question for you${by ? `, from ${by}` : ''}` : nameIn(app, t), p && !you && !app.person(t.who) && el('small', {}, ' has left')),
          t.state === 'done' && icon('check')),
        !up && el('span', { class: 'kbtext' }, plain(app.chat.names(t.text))),
        badges(t), note && el('span', { class: 'kbnote' }, note)),
      up && t.state !== 'todo' && el('div', { class: 'kbtext' }, prose(app.chat.names(t.text))),
      t.state === 'doing' && el('p', { class: 'kblive' }, going(app, t)),
      question && el('p', { class: 'asks' }, question), t.state === 'ready' && el('p', { class: 'kbready' }, `${p?.name ?? 'They'} has finished`), verdict(app, t, up), asksLine(app, t),
      you && t.state === 'asks' && answerBox(app, t),
      acts.length > 0 && el('div', { class: 'kbacts' }, acts), up && inside(t));
  }

  // Opens a card, or closes it and keeps what you changed on it.
  async function turn(id) {
    if (held?.moved) return;
    const was = typed;
    typed = null; asking = 0; clearing = false;
    open = open === id ? 0 : id;
    paint();
    nodes.get(id)?.node.scrollIntoView({ block: 'nearest' });
    try { await was?.keep(); } catch { /* the office has said why */ }
  }

  // The top: the people. A click shows only their cards, and a card dropped on a face is theirs.
  const strip = el('div', { class: 'kbteam', role: 'group', 'aria-label': 'Show the cards of one person' });
  function faces() {
    const count = (id) => s().plan.filter((t) => t.who === id && t.state !== 'done').length;
    const key = JSON.stringify([only, s().team.map((p) => [p.id, p.name, p.looks, count(p.id)])]);
    if (strip.dataset.key === key) return;
    strip.dataset.key = key;
    const press = (id) => { only = only === id ? '' : id; who.value = only; paint(); };
    strip.replaceChildren(el('button', { type: 'button', class: 'kbwho every', 'aria-pressed': String(!only), on: { click: () => press('') } }, el('i', { class: 'mark' }, icon('people')), el('span', {}, 'Everyone')),
      ...s().team.map((p) => el('button', { type: 'button', class: 'kbwho', 'aria-pressed': String(only === p.id), title: only === p.id ? 'Show all cards' : `Show only the cards of ${p.name}`, data: { who: p.id }, on: { click: () => press(p.id) } },
        app.face(p, 88), el('span', {}, p.name), count(p.id) > 0 && el('em', {}, count(p.id)))));
  }

  const what = el('textarea', { rows: 1, placeholder: 'Write a new card', maxLength: 8000, 'aria-label': 'What has to be done', on: { focus: () => { add.classList.add('on'); }, keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); add.requestSubmit(); } } } });
  const who = people(app, '', null, 'Nobody yet');
  const add = el('form', { class: 'kbadd', on: { submit: async (e) => {
    e.preventDefault();
    if (!what.value.trim()) { what.focus(); return; }
    try { await app.call('todo', { act: 'add', ids: [], who: who.value, text: what.value.trim() }); } catch { return; }
    what.value = '';
    what.focus();
  } } }, what, el('div', {}, who, el('button', { type: 'submit' }, icon('plus'), 'Add')));

  const cols = el('div', { class: 'kbcols' });
  const parts = Object.fromEntries(COLUMNS.map((c) => {
    const n = el('span'), tools = el('div', { class: 'kbtools' }), list = el('ul', { class: 'kbcards' }), none = el('p', { class: 'kbnone' }, c.none), say = el('p', { class: 'kbsay' });
    const body = el('div', { class: 'kbbody' }, c.id === 'todo' && add, tools, list, none, c.id === 'todo' && el('div', { class: 'kbfoot' }, el('button', { type: 'button', class: 'link lone', on: { click: () => app.go('calendar') } }, icon('date'), 'Every week, or later? Use the calendar'), autoTick(app)));
    const root = el('section', { class: 'kbcol', 'aria-label': c.name, data: { id: c.id } }, el('h3', {}, c.name, n), body, say);
    cols.append(root);
    return [c.id, { root, n, tools, list, none, say, body }];
  }));

  function paint(from) {
    if (held) { late = true; return; }
    faces();
    const at = document.activeElement, f = cols.contains(at) && at.dataset.f, near = f && at.closest('.kbcard')?.dataset.id;
    const old = new Map([...nodes].map(([id, { node }]) => [id, node.isConnected ? node.getBoundingClientRect() : null])), seen = new Set();
    if (from) old.set(from.id, from.rect);
    if (only && !app.person(only)) only = '';
    for (const c of COLUMNS) {
      const { n, tools, list, none, root } = parts[c.id], mine = cardsIn(s().plan, c.id).filter((t) => !only || t.who === only), shown = c.id === 'done' && !all ? mine.slice(0, MOST) : mine;
      n.textContent = mine.length;
      root.dataset.some = mine.length > 0;
      none.hidden = mine.length > 0;
      const fit = mine.filter((t) => app.person(t.who));
      tools.replaceChildren(...(c.id === 'todo' && fit.length > 1 ? [does(`Start all ${fit.length}`, async () => { await typed?.keep(); await app.call('todo', { act: 'start', ids: fit.map((t) => t.id) }); }), el('small', {}, cost(app, fit))]
        : c.id === 'done' && mine.length ? clearing ? [el('b', {}, mine.length === 1 ? 'Remove this card for good?' : `Remove these ${mine.length} cards for good?`), does('Remove', async () => { clearing = false; await removeCards(app, mine.map((t) => t.id)); }, 'bad'), button('Keep', () => { clearing = false; paint(); })]
          : [button('Clear this column', () => { clearing = true; paint(); parts.done.tools.scrollIntoView({ block: 'nearest' }); parts.done.tools.querySelector('button').focus({ preventScroll: true }); }, 'link')] : []));
      list.replaceChildren(...shown.map((t) => {
        seen.add(t.id);
        // A card that has not changed stays as it is, with anything you were typing on it.
        const last = t.state === 'asks' && s().chats[t.who]?.at(-1)?.id, top = open === t.id && t.state === 'todo' && s().plan.find((x) => x.state === 'todo')?.id === t.id;
        const key = JSON.stringify([t, app.known(t.who)?.name, app.known(t.who)?.looks, !!app.person(t.who), open === t.id, asking === t.id, last, top, t.state === 'todo' && open === t.id && s().team.map((p) => p.name), t.state !== 'todo' && since(t.moved), ofJob(app, t).length]);
        if (nodes.get(t.id)?.key !== key) nodes.set(t.id, { key, node: card(t) });
        return nodes.get(t.id).node;
      }), ...(shown.length < mine.length ? [el('li', { class: 'kbrest' }, button(`Show all ${mine.length}`, () => { all = true; paint(); }, 'link'))] : []));
    }
    for (const id of nodes.keys()) if (!seen.has(id)) nodes.delete(id);
    if (near && document.activeElement !== at) { const node = nodes.get(+near)?.node; (node?.querySelector(`[data-f="${f}"]`) ?? node?.querySelector('.kblook'))?.focus({ preventScroll: true }); }
    if (calm.matches) return;
    // Cards glide to where they belong now.
    for (const [id, { node }] of nodes) {
      const a = old.get(id), b = node.getBoundingClientRect();
      if (a === undefined) { if (old.size) node.animate([{ opacity: 0, transform: 'scale(.94)' }, {}], { duration: 220, easing: 'ease-out' }); continue; }
      if (!a || !node.isConnected || Math.hypot(a.left - b.left, a.top - b.top) < 2) continue;
      node.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 340, easing: 'cubic-bezier(.2, .9, .25, 1)' });
    }
  }

  // Dragging. A mouse takes a card along at once, a finger after a moment, so that it can still scroll.

  function grab(e) {
    const node = e.target.closest('.kbcard');
    if (!node || held || e.button || !e.isPrimary || e.target.closest('textarea, select, input, a, button:not(.kblook)')) return;
    const t = s().plan.find((x) => x.id === +node.dataset.id), touch = e.pointerType === 'touch', x0 = e.clientX, y0 = e.clientY;
    if (!t) return;
    let x = x0, y = y0, frame = 0, over = null;
    const timer = touch && setTimeout(lift, 260);
    const gap = el('li', { class: 'kbgap', 'aria-hidden': 'true' });

    function lift() {
      const r = node.getBoundingClientRect(), ghost = node.cloneNode(true);
      // A copy of a canvas is empty.
      ghost.querySelectorAll('canvas').forEach((c, i) => c.getContext('2d').drawImage(node.querySelectorAll('canvas')[i], 0, 0));
      Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
      ghost.classList.add('kbghost');
      held = { moved: true, ghost };
      gap.style.height = `${Math.min(r.height, 120)}px`;
      node.classList.add('away');
      cols.closest('dialog').append(ghost);
      cols.parentElement.classList.add('drag');
      for (const c of COLUMNS) { const m = may(app, t, c.id), part = parts[c.id]; part.say.textContent = m.say; part.root.classList.add(m.ok ? 'can' : 'cant'); }
      strip.classList.toggle('can', t.state !== 'doing');
      follow();
      frame = requestAnimationFrame(pull);
    }
    // Scrolls when you hold a card near an edge.
    function pull() {
      if (!held) return;
      const side = cols.getBoundingClientRect(), body = over?.closest?.('.kbcol')?.querySelector('.kbbody'), b = body?.getBoundingClientRect();
      if (x < side.left + 44) cols.scrollLeft -= 9; else if (x > side.right - 44) cols.scrollLeft += 9;
      if (b) { if (y < b.top + 40) body.scrollTop -= 8; else if (y > b.bottom - 40) body.scrollTop += 8; }
      follow();
      frame = requestAnimationFrame(pull);
    }
    function follow() {
      held.ghost.style.transform = `translate(${x - x0}px, ${y - y0}px) rotate(1.6deg)`;
      const hit = document.elementFromPoint(x, y), now = hit?.closest('.kbwho[data-who]') ?? hit?.closest('.kbcol');
      if (now !== over) { over?.classList.remove('over'); over = now; if (now && (now.matches('.can') || now.parentElement.matches('.can.kbteam'))) now.classList.add('over'); }
      if (now?.dataset.id !== 'todo' || !now.matches('.can')) { gap.remove(); return; }
      // The gap shows where the card will stand.
      const list = parts.todo.list, next = [...list.querySelectorAll('.kbcard:not(.away)')].find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      if (next ? gap.nextElementSibling !== next : gap.parentElement !== list || gap.nextElementSibling) list.insertBefore(gap, next ?? null);
    }
    async function let_go(done) {
      clearTimeout(timer); cancelAnimationFrame(frame);
      for (const [name, fn] of Object.entries(on)) document.removeEventListener(name, fn, true);
      if (!held) return;
      const { ghost } = held, to = done ? over : null, before = gap.isConnected ? [...parts.todo.list.children].slice([...parts.todo.list.children].indexOf(gap) + 1).find((c) => c.matches('.kbcard:not(.away)')) : null;
      // The click that follows belongs to the drag.
      const quiet = (c) => { c.preventDefault(); c.stopPropagation(); };
      document.addEventListener('click', quiet, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', quiet, true), 60);
      cols.parentElement.classList.remove('drag'); strip.classList.remove('can'); over?.classList.remove('over');
      for (const c of COLUMNS) parts[c.id].root.classList.remove('can', 'cant');
      ghost.classList.add('down');
      const news = new Promise((r) => { heard = r; setTimeout(r, 500); });
      let did = false;
      try { did = to && await drop(t, to, before ? +before.dataset.id : 0); } catch { /* the office has said why */ }
      if (did) await news;
      gap.remove(); node.classList.remove('away');
      const rect = ghost.getBoundingClientRect();
      ghost.remove();
      held = null; late = false;
      paint({ id: t.id, rect });
    }
    const on = {
      pointermove: (m) => { if (m.pointerId !== e.pointerId) return; x = m.clientX; y = m.clientY; if (held) { follow(); return; } const far = Math.hypot(x - x0, y - y0); if (touch ? far > 9 : far > 5) { if (touch) let_go(false); else lift(); } },
      pointerup: (m) => { if (m.pointerId === e.pointerId) let_go(true); },
      pointercancel: (m) => { if (m.pointerId === e.pointerId) let_go(false); },
      keydown: (k) => { if (k.key === 'Escape' && held) { k.preventDefault(); k.stopPropagation(); let_go(false); } },
    };
    for (const [name, fn] of Object.entries(on)) document.addEventListener(name, fn, true);
  }

  // Does what the column said. Gives whether the board is about to change.
  async function drop(t, to, before) {
    // What you have just written on the card goes along.
    if (typed?.id === t.id) await typed.keep();
    if (to.dataset.who) {
      if (t.state === 'doing') { app.note(`${nameIn(app, t)} is working on that. Stop it first, and then give it to someone else.`, true); return false; }
      if (t.who === to.dataset.who) return false;
      await call('give', t, { who: to.dataset.who });
      return true;
    }
    const col = to.dataset.id, was = columnOf(t), m = may(app, t, col);
    if (!m.ok) { if (col !== was) app.note(`${m.say}.`, true); return false; }
    if (col === 'done') { await call('done', t); return true; }
    if (col === 'yours') { await call('open', t); return true; }
    if (col === 'doing') { if (!app.person(t.who)) { asking = open = t.id; typed = null; return false; } await start(t); return true; }
    if (was === 'doing') await call('stop', t); else if (was !== 'todo') await call('open', t);
    await app.call('todo', { act: 'place', ids: [t.id, before] });
    return true;
  }

  cols.addEventListener('pointerdown', grab);
  // Once a card is lifted, a finger moves the card and not the page.
  cols.addEventListener('touchmove', (e) => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  cols.addEventListener('contextmenu', (e) => { if (finger.matches && e.target.closest('.kbcard')) e.preventDefault(); });
  // Escape closes the open card first, and the window after that.
  const escape = (e) => { if (e.key !== 'Escape' || !open || held) return; const id = open; e.preventDefault(); e.stopPropagation(); turn(id).then(() => nodes.get(id)?.node.querySelector('.kblook')?.focus()); };
  document.addEventListener('keydown', escape, true);

  const live = () => { for (const t of s().plan) if (t.state === 'doing') { const p = nodes.get(t.id)?.node.querySelector('.kblive'), words = going(app, t); if (p && p.textContent !== words) p.textContent = words; } };
  const run = runPanel(app), all_of_it = () => { run.paint(); paint(); };
  return {
    node: [run.node, strip, cols], button: run.button, paint: all_of_it, live: () => { run.paint(); live(); },
    plan: () => { heard(); all_of_it(); },
    hint: finger.matches ? 'Hold a card for a moment to drag it.' : 'Drag a card to a column, or onto a face.',
    // What you changed on an open card is kept when the window closes.
    close: () => { document.removeEventListener('keydown', escape, true); typed?.keep().catch(() => {}); },
  };
}

// The board on the wall of the 3D office. `dark` is for the screen on the trading floor, which is
// too small for what the cards say.
export function paintBoard(app, g, W, H, { sign, body, wrap, dark }) {
  const P = dark ? { back: '#0a1a19', line: '#17332f', head: '#d8ece4', dim: '#7fa399', card: '#17332f', ink: '#d8ece4', soft: '#a9c9bf' } : { back: '#fbfaf4', line: '#dfe3da', head: '#1b3a35', dim: '#8b978f', card: '#fff3c4', ink: '#1b3a35', soft: '#51625b' };
  const TONE = { todo: dark ? '#7fa399' : '#8fa39a', doing: '#e7b93c', yours: '#e0492f', done: '#2f9a78' }, NOTE = dark ? {} : { doing: '#fbe39a', yours: '#ffd3c6', done: '#d5ecdf' };
  g.fillStyle = P.back; g.fillRect(0, 0, W, H);
  const col = W / 4, pad = dark ? 6 : 12, top = dark ? 50 : 58, row = dark ? 44 : 82, rows = Math.floor((H - top - 4) / (row + 6));
  COLUMNS.forEach((c, k) => {
    const x = k * col, mine = cardsIn(app.state.plan, c.id);
    if (k) { g.fillStyle = P.line; g.fillRect(x - 1, 10, 2, H - 20); }
    g.fillStyle = TONE[c.id]; g.fillRect(x + pad, top - 12, col - pad * 2, dark ? 4 : 6);
    g.textAlign = 'right'; g.font = `700 ${dark ? 26 : 36}px ${sign}`; g.fillStyle = c.id === 'yours' && mine.length ? TONE.yours : P.dim;
    g.fillText(String(mine.length), x + col - pad, top - 21);
    g.textAlign = 'left'; g.fillStyle = P.head; g.font = `700 ${dark ? 22 : 34}px ${sign}`;
    g.fillText(c.name, x + pad, top - 21, col - pad * 2 - (dark ? 26 : 44));
    mine.slice(0, rows).forEach((t, i) => {
      const y = top + 4 + i * (row + 6), w = col - pad * 2, p = app.known(t.who), last = i === rows - 1 && mine.length > rows;
      if (last) { g.fillStyle = P.dim; g.font = `600 ${dark ? 22 : 28}px ${sign}`; g.fillText(`and ${mine.length - i} more`, x + pad, y + row * 0.5 + 8); return; }
      if (t.urgent && c.id !== 'done') { g.fillStyle = TONE.yours; g.fillRect(x + pad - 4, y, 4, row); }
      if (!dark) { g.fillStyle = '#1b3a3526'; g.fillRect(x + pad + 2, y + 3, w, row); }
      g.fillStyle = NOTE[c.id] ?? P.card; g.fillRect(x + pad, y, w, row);
      const size = row - 10;
      if (p && t.who !== 'you') g.drawImage(app.face(p, 196), x + pad + 5, y + 5, size, size);
      else { g.fillStyle = t.who === 'you' ? TONE.yours : P.line; g.fillRect(x + pad + 5, y + 5, size, size); g.fillStyle = '#fff'; g.font = `700 ${size * 0.8}px ${sign}`; g.textAlign = 'center'; g.fillText(t.who === 'you' ? '?' : '', x + pad + 5 + size / 2, y + 5 + size * 0.78); g.textAlign = 'left'; }
      const tx = x + pad + size + 13, tw = w - size - 18;
      g.fillStyle = P.ink; g.font = `700 ${dark ? 23 : 25}px ${sign}`;
      g.fillText(nameIn(app, t), tx, y + (dark ? 30 : 24), tw);
      if (dark) return;
      g.fillStyle = P.soft; g.font = `500 18px ${body}`;
      wrap(g, plain(app.chat.names(t.text)), tw, 2).forEach((l, n) => g.fillText(l, tx, y + 46 + n * 21, tw));
    });
  });
}
