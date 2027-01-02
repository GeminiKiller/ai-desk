// The notice board, the office log, and the two things that need a second thought: firing someone
// and resetting the office.
import { el } from './kit.js';
import { internOf } from './interns.js';
import { welcomeDialog } from './setup.js';

const when = (at) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function boardDialog(app) {
  const s = app.state;
  const text = el('textarea', { rows: 5, maxLength: 8000, value: s.settings.notice ?? '', placeholder: 'We open the bakery on 1 March. Until then, that comes first.' });
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    try { await app.call('settings', { ...app.state.settings, notice: text.value.trim() }); }
    catch (err) { wrong.textContent = err.message; wrong.hidden = false; return; }
    shut();
    app.note(text.value.trim() ? 'Pinned up. Everyone reads it before their next answer.' : 'The board is empty now.');
  } } },
    el('h2', {}, 'Notice board'),
    el('label', { class: 'field' }, el('span', {}, 'For the whole team'), text,
      el('small', {}, 'Everyone reads this before each answer. Good for what matters this week. What is always true goes in the handbook.')),
    wrong,
    el('div', { class: 'row end' }, el('button', { type: 'submit', class: 'main' }, 'Pin it up')),
    el('h3', {}, 'Office log'),
    s.log.length
      ? el('ol', { class: 'history' }, [...s.log].reverse().map((e) => el('li', { data: { kind: e.kind } },
        el('time', {}, when(e.at)), el('b', {}, e.text), e.why && el('p', {}, `Reason: ${e.why}`),
        s.undo?.at === e.at && el('button', { type: 'button', class: 'link', on: { click: () => undoDialog(app, e.kind === 'moved') } }, e.kind === 'moved' ? 'Undo this move' : 'Undo this reset'))))
      : el('p', {}, 'Nothing yet. When someone joins, changes or is fired, it is written down here.')));
}

export function fireDialog(app, p) {
  const why = el('textarea', { rows: 2, maxLength: 500, placeholder: 'You can leave this empty' });
  const busy = [1, 2, 3].includes(app.status(p.id).doing), mentor = app.person(p.mentor), intern = internOf(app, p.id);
  app.dialog((shut) => el('form', { class: 'sheet small', on: { submit: async (e) => {
    e.preventDefault();
    try { await app.call('fire', { who: p.id, why: why.value.trim() }); } catch { return; }
    shut();
    app.note(`${p.name} is packing up.`);
  } } },
    el('h2', {}, mentor ? `End ${p.name}’s internship?` : `Fire ${p.name}?`),
    el('p', {}, `${busy ? `${p.name} is still working, and stops now. ` : ''}The desk becomes free. Your chat is kept, and you can ${mentor ? `take ${p.name}` : `hire ${p.name}`} back from "Add a co-worker".`),
    intern && el('p', {}, el('b', {}, `${intern.name} leaves too. `), `An intern cannot stay without their mentor. To keep ${intern.name}, first choose "Take ${intern.name} on for good" in their chat.`),
    el('label', { class: 'field' }, el('span', {}, 'Why?'), why, el('small', {}, 'Goes in the office log, on the notice board.')),
    el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'submit', class: 'main danger' }, mentor ? 'End the internship' : intern ? `Fire ${p.name}, and ${intern.name} leaves` : `Fire ${p.name}`))));
}

export function resetDialog(app) {
  const s = app.state, picked = new Set();
  const said = Object.values(s.chats).reduce((n, lines) => n + lines.length, 0);
  const word = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, on: { input: () => ready() } });
  const go = el('button', { type: 'submit', class: 'main danger', disabled: true }, 'Reset the office');
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const ready = () => { go.disabled = !picked.size || word.value.trim().toLowerCase() !== 'reset'; };
  const part = (id, title, text) => el('label', { class: 'pick' },
    el('input', { type: 'checkbox', on: { change: (e) => { if (e.target.checked) picked.add(id); else picked.delete(id); ready(); } } }),
    el('span', {}, el('b', {}, title), el('i', {}, text)));
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    go.disabled = true;
    try { await app.call('reset', { parts: [...picked], word: word.value }); }
    catch (err) { wrong.textContent = err.message; wrong.hidden = false; ready(); return; }
    shut();
    await app.reload();
    app.note('The office was reset. You can undo it on the notice board.');
    if (picked.has('settings')) welcomeDialog(app);
  } } },
    el('h2', {}, 'Reset the office'),
    el('fieldset', { class: 'picks' }, el('legend', {}, 'What goes back to how it was on the first day?'),
      part('chats', 'Chats, notebooks, to-do list and calendar', `Everyone forgets what was said and what they wrote down about you, meetings are gone, and the to-do list and the calendar are empty. There ${said === 1 ? 'is 1 message' : `are ${said} messages`} now, and ${s.plan.length === 1 ? '1 job' : `${s.plan.length} jobs`}${s.calendar.jobs.length ? `, and ${s.calendar.jobs.length} on the calendar` : ''}.`),
      part('team', 'Team and skills', 'The first team comes back. People and skills you added, changed or fired go back too.'),
      part('company', 'Company handbook', 'What the company does, and every SOP you wrote.'),
      part('decor', 'Decoration, pets and how you look', 'The first look, the first things and Kopi the cat come back.'),
      part('settings', 'Settings and notice board', 'Your name, the choice of AI, the limit and the notice.')),
    el('p', { class: 'careful' }, el('b', {}, 'Before you do this'), ` Anyone who is answering now is stopped. A copy is kept, so you can undo the reset on the notice board, until you reset again. ${s.preview ? 'The office log is' : 'Your shared folder, the filing cabinet and the office log are'} never touched.`),
    el('label', { class: 'field' }, el('span', {}, 'Type the word reset to go on'), word),
    wrong,
    el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), go)));
}

function undoDialog(app, moved) {
  app.dialog((shut) => el('div', { class: 'sheet small' },
    el('h2', {}, moved ? 'Bring the last team back?' : 'Undo the reset?'),
    el('p', {}, `${moved ? 'The team, the chats and the handbook from before come back.' : 'Everything it took away comes back.'} What you have done in its place since ${when(app.state.undo.at)} is moved aside.`),
    el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'),
      el('button', { type: 'button', class: 'main', on: { click: async () => {
        try { await app.call('undo'); } catch { return; }
        shut();
        app.note('Everything is back.');
      } } }, moved ? 'Bring them back' : 'Undo the reset'))));
}
