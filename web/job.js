// Giving out work, and the first steps of somebody who is new here.
import { el, icon } from './kit.js';
import { blanks, fillIn } from './companies.js';

// Whoever runs the team, for work when you do not know who it is for. They hand on what others do
// better.
export const leadOf = (app) => app.state.team.find((p) => /\b(manager|lead|leader|head|director|chief|boss)\b/i.test(p.role)) ?? app.state.team[0];

export function jobDialog(app, { text = '' } = {}) {
  if (!app.state.team.length) { app.note('Nobody works here yet. Add a co-worker first.'); app.hire(); return; }
  const lead = leadOf(app);
  let who = lead.id, files = [];
  const box = el('textarea', { rows: 3, maxLength: 8000, value: text, autofocus: true, placeholder: 'A one-page price list for my cake shop, ready to print.', on: { input: () => wrong.hidden || say(''), keydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } } } });
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true }), say = (t) => { wrong.textContent = t; wrong.hidden = !t; };
  const seats = el('div', { class: 'seats' }), told = el('small', { role: 'status' }), ideas = el('div', { class: 'ideas' }), held = el('div', { class: 'held' });
  const go = el('button', { type: 'submit', class: 'main' });
  const paint = () => {
    const p = app.person(who);
    seats.replaceChildren(...app.state.team.map((q) => el('button', { type: 'button', 'aria-pressed': String(q.id === who), title: q.role, data: { id: q.id }, on: { click: () => { who = q.id; paint(); seats.querySelector(`[data-id="${q.id}"]`).focus(); } } }, app.face(q, 80), el('span', {}, q.name))));
    told.textContent = p === lead ? `${p.name}, ${p.role.toLowerCase()}. Not sure who should do it? ${p.name} passes it on to the right person.` : `${p.name}, ${p.role.toLowerCase()}.`;
    ideas.replaceChildren(...p.ask.slice(0, 3).map((q) => el('button', { type: 'button', on: { click: () => { box.value = q; box.focus(); } } }, q)));
    go.textContent = `Give it to ${p.name}`;
  };
  const hold = () => held.replaceChildren(...files.map((f) => el('span', {}, icon('clip'), f.name, el('button', { type: 'button', 'aria-label': `Leave out ${f.name}`, on: { click: () => { files = files.filter((x) => x !== f); hold(); } } }, icon('close')))));
  const pick = el('input', { type: 'file', multiple: true, hidden: true, on: { change: () => { files = [...files, ...pick.files]; pick.value = ''; hold(); } } });
  const form = el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    if (!box.value.trim() && !files.length) { say('Write down what you need first.'); box.focus(); return; }
    go.disabled = true;
    const sent = await app.chat.give(who, box.value.trim(), files);
    go.disabled = false;
    if (sent) app.chat.show(who);
    if (sent && form.isConnected) form.closest('dialog').close();
  } } },
    el('h2', {}, 'Give a job'),
    el('label', { class: 'field' }, el('span', {}, 'What do you need?'), box),
    held, pick, ideas,
    el('fieldset', { class: 'for' }, el('legend', {}, 'Who is it for?'), seats, told), wrong,
    el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: () => pick.click() } }, icon('clip'), 'Add a photo or file'),
      el('button', { type: 'button', on: { click: () => {
        if (files.length) { say('A job on the calendar cannot carry files. Give the file to them first, and then name it in the job.'); return; }
        app.plan_job({ who, text: box.value.trim() });
      } } }, icon('date'), 'Later, or again'), go));
  app.dialog(() => form);
  paint();
}

// The first steps

const KEY = 'steps';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const keep = (change) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...change })); } catch { /* private window */ } };
const card = el('section', { id: 'steps', 'aria-label': 'First steps', hidden: true });
document.body.append(card);

// Marks a step as done.
export function did(app, step) { if (!read()[step]) { keep({ [step]: true }); steps(app); } }

// The card that says what to do first. It goes away once everything is done, or when you hide it.
export function steps(app) {
  const s = app.state, done = read();
  if (!s?.settings.welcomed || done.hidden) { card.hidden = true; return; }
  const gave = done.gave || Object.values(s.chats).some((lines) => lines.some((l) => l.who === 'you' && l.kind === 'say'));
  // An office that was busy before this card existed does not need it.
  if (!done.seen && gave) { keep({ hidden: true }); card.hidden = true; return; }
  keep({ seen: true });
  const empty = blanks(s.about), fresh = (s.papers ?? []).find((p) => p.fresh && app.person(p.who));
  const all = [
    { done: gave, name: 'Give someone a job', about: 'Write what you need, as you would to a colleague.', go: () => app.go('job') },
    // Whoever follows a script makes nothing to look at.
    s.using === 'practice' && !s.preview ? { name: 'Connect an AI', about: 'Now they only follow a script. With Claude or ChatGPT they do real work.', go: () => app.go('settings') }
      : { done: done.opened, name: 'Look at what they made', about: fresh ? `${app.person(fresh.who).name} put something on the desk. Click it.` : 'It lands on their desk as paper, and in the filing cabinet.', go: () => (fresh ? app.openDesk(fresh.who) : app.go('files')) },
    ...(s.about || empty ? [{ done: !empty, name: 'Tell them about your company', about: `${empty} ${empty === 1 ? 'thing is' : 'things are'} still empty in the handbook.`, go: () => fillIn(app) }] : []),
  ];
  const next = all.find((x) => !x.done);
  if (!next) { keep({ hidden: true }); card.hidden = true; return; }
  card.replaceChildren(
    el('div', { class: 'top' }, el('b', {}, 'First steps'), el('button', { type: 'button', class: 'link', on: { click: () => { keep({ hidden: true }); card.hidden = true; } } }, 'Hide')),
    el('ol', {}, all.map((x) => el('li', { class: x.done ? 'done' : x === next ? 'next' : '' }, el('button', { type: 'button', disabled: !!x.done, on: { click: x.go } }, el('span', { class: 'dot' }, x.done && icon('check')), el('span', {}, el('b', {}, x.name), x === next && el('i', {}, x.about)))))));
  card.hidden = false;
}
