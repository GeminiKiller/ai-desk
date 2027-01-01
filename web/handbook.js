// The company handbook: what the company does, and how it does things. Everyone on the team reads it
// before each answer.
import { notebookDialog } from './notebook.js';
import { el, icon } from './kit.js';
import { readText } from './word.js';
import { blanks, fillIn } from './companies.js';

// The same limit as in office/handbook.blood.
const FULL = 40000;
const size = (text) => new TextEncoder().encode(text ?? '').length;
const used = (about, sops) => size(about) + sops.reduce((n, s) => n + size(s.name) + size(s.about) + size(s.body), 0);

const EXAMPLES = [
  { name: 'Answer a complaint', about: 'A customer is unhappy and writes to us.', body: '1. Thank them, and say in one sentence what went wrong for them.\n2. Say sorry once. Do not blame anyone.\n3. Say what we will do about it, and by when.\n4. If it costs us more than 50, ask the boss before promising anything.\n5. Write it down in the shared folder, in complaints.md.' },
  { name: 'Give a refund', about: 'Someone asks for their money back.', body: '1. Ask for the order number and the date.\n2. Up to 30 days after they bought it: say yes, without asking why.\n3. After 30 days: ask the boss first.\n4. Say when the money arrives.' },
  { name: 'Check before it goes out', about: 'Something is about to be sent to a customer or put online.', body: '1. Read it once from start to end, as if you were the customer.\n2. Check every name, price and date against where it came from.\n3. Have a second person read it.\n4. Say what you did not check.' },
];

// What is typed but not saved yet, so that closing the window by accident loses nothing.
let draft = null;

const lead = (team) => team.find((p) => /manager|lead|planner/i.test(p.role)) ?? team[0];
const followers = (app, s) => app.state.team.filter((p) => s.who.includes(p.id));

export function handbookDialog(app) {
  const s = app.state, helper = lead(s.team);
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const about = el('textarea', { rows: 6, value: draft ?? s.about, placeholder: 'We are Crumb, a small bakery in Ipoh. We sell bread and cakes to people in the neighbourhood, and to four cafes.\nOpen Tuesday to Sunday, 8 to 3. Prices are in ringgit.\nWe never promise a delivery time.', on: { input: () => { draft = about.value === app.state.about ? null : about.value; ready(); } } });
  const save = el('button', { type: 'submit', class: 'main' }, 'Save');
  const state = el('small', { role: 'status' });
  const ready = () => { save.disabled = draft === null; state.textContent = draft === null ? '' : 'Not saved yet'; };
  const keep = async () => {
    if (draft === null) return true;
    try { await app.call('about', { text: draft.trim() }); } catch (err) { wrong.textContent = err.message; wrong.hidden = false; return false; }
    app.state.about = draft.trim();
    draft = null;
    ready();
    return true;
  };
  const open = async (sop) => { if (await keep()) sopDialog(app, sop); };
  const part = used(s.about, s.sops) / FULL;
  app.dialog((shut) => el('div', { class: 'sheet book' },
    el('h2', {}, 'Company handbook'),
    el('p', {}, 'The whole team reads this before each answer.'),
    el('form', { class: 'field', on: { submit: async (e) => { e.preventDefault(); if (await keep()) app.note('Saved. Everyone reads it before their next answer.'); } } },
      el('label', { class: 'field' }, el('span', {}, 'What the company does'), about),
      draft === null && blanks(s.about) > 0 && el('p', { class: 'careful' }, el('b', {}, `${blanks(s.about) === 1 ? '1 blank' : `${blanks(s.about)} blanks`} to fill in.`), ' ', el('button', { type: 'button', class: 'link', on: { click: () => fillIn(app) } }, 'Fill them in')),
      el('small', {}, 'What you sell, to whom, your prices and hours, and what you never do. What is not written here, they have to ask you. Leave out passwords and private details of people: the handbook goes to the AI with every answer.'),
      wrong,
      el('div', { class: 'row end' }, state, save)),
    el('div', { class: 'title' }, el('h3', {}, 'How we do things'), s.sops.length > 0 && el('button', { type: 'button', class: 'main', on: { click: () => open() } }, icon('plus'), 'Add an SOP')),
    s.sops.length
      ? el('ul', { class: 'sops' }, [...s.sops].sort((a, b) => a.name.localeCompare(b.name)).map((x) => {
        const who = followers(app, x), first = who[0] ?? helper;
        return el('li', {},
          el('button', { type: 'button', class: 'sop', on: { click: () => open(x) } }, el('b', {}, x.name), x.about && el('span', {}, x.about),
            el('i', {}, who.length ? who.map((p) => app.face(p, 48)) : false, who.length ? `Only ${who.map((p) => p.name).join(', ')}` : 'Everyone')),
          first && el('button', { type: 'button', class: 'plain', title: `Ask ${first.name} to walk you through it`, on: { click: async () => {
            if (!await keep()) return;
            shut();
            app.chat.offer(first.id, `Let me check that the handbook is clear. This happens: ${(x.about || x.name).replace(/[.!?]*$/, '.')} What do you do, step by step?`);
          } } }, `Test ${first.name}`));
      }))
      : el('div', { class: 'first' },
        el('p', {}, 'An SOP (standard operating procedure) is one job, written down step by step. The team follows the steps in order, and tells you when one does not fit.'),
        el('button', { type: 'button', class: 'main', on: { click: () => open() } }, icon('plus'), 'Add your first SOP')),
    el('p', { class: 'which' }, el('b', {}, 'What the team learned from you'), el('button', { type: 'button', class: 'plain', on: { click: async () => { if (await keep()) notebookDialog(app, 'all'); } } }, 'Open the team’s notebook')),
    helper && el('p', { class: 'ask' }, app.face(helper, 96), el('span', {}, el('b', {}, 'Rather talk than type?'), ` ${helper.name} asks you a few questions and writes the SOP. `,
      el('button', { type: 'button', class: 'link', on: { click: async () => {
        if (!await keep()) return;
        shut();
        app.chat.offer(helper.id, 'Help me write an SOP for our handbook, about: ');
      } } }, `Ask ${helper.name}`))),
    part > 0 && el('p', { class: `room${part > 0.5 ? ' much' : ''}` }, el('meter', { min: 0, max: 1, value: part, high: 0.8 }), `The handbook is ${Math.max(1, Math.round(part * 100))}% full. All of it goes along with every answer, so a short one is easier on your AI plan.`)));
  ready();
}

// Writing or changing one SOP. `sop` without an id is a new one that is filled in already.
export function sopDialog(app, sop) {
  const editing = !!sop?.id, k = { id: '', name: '', about: '', who: [], body: '', ...structuredClone(sop ?? {}) };
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const fail = (text) => { wrong.textContent = text; wrong.hidden = !text; };
  const name = el('input', { type: 'text', maxLength: 80, placeholder: 'Give a refund', autofocus: !sop });
  const about = el('input', { type: 'text', maxLength: 240, placeholder: 'Someone asks for their money back.' });
  const body = el('textarea', { rows: 9, placeholder: '1. Ask for the order number and the date.\n2. Up to 30 days after they bought it: say yes.\n3. After 30 days: ask the boss first.' });
  const fill = () => { name.value = k.name; about.value = k.about; body.value = k.body; };
  for (const [key, box] of Object.entries({ name, about, body })) box.addEventListener('input', () => { k[key] = box.value; fail(''); });
  fill();

  const pick = el('input', { type: 'file', accept: '.docx,.txt,.md,text/plain', hidden: true, on: { change: async () => {
    const file = pick.files[0];
    pick.value = '';
    if (!file) return;
    fail('');
    try { k.body = await readText(file); } catch (err) { fail(err.message); return; }
    k.name ||= file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim();
    fill();
    app.note('Read it through once. Pictures and layout do not come along.');
  } } });

  const seats = el('div', { class: 'seats' }), told = el('small', { role: 'status' });
  const seat = (p) => el('button', { type: 'button', 'aria-pressed': String(k.who.includes(p.id)), title: p.role, data: { id: p.id }, on: { click: () => {
    k.who = k.who.includes(p.id) ? k.who.filter((x) => x !== p.id) : [...k.who, p.id];
    sit();
    seats.querySelector(`[data-id="${p.id}"]`).focus();
  } } }, app.face(p, 80), el('span', {}, p.name));
  const sit = () => {
    seats.replaceChildren(...app.state.team.map(seat));
    const here = followers(app, k).map((p) => p.name);
    told.textContent = here.length ? `Only ${here.join(' and ')}. The others know it exists, and send this work there.` : 'Nobody is picked, so everyone follows it.';
  };
  sit();

  const starters = el('div', { class: 'chips' }, EXAMPLES.map((x) => el('button', { type: 'button', on: { click: () => { Object.assign(k, x); fill(); fail(''); body.focus(); } } }, x.name)));
  const back = () => handbookDialog(app);
  app.dialog(() => el('form', { class: 'sheet', noValidate: true, on: { submit: async (e) => {
    e.preventDefault();
    try { await app.call('sop', { sop: { id: k.id, name: k.name.trim(), about: k.about.trim(), who: k.who, body: k.body.trim() }, replacing: editing }); } catch (err) { fail(err.message); return; }
    await app.reload();
    back();
    app.note(editing ? 'Saved. Everyone reads the new version from now on.' : `"${k.name.trim()}" is in the handbook.`);
  } } },
    el('h2', {}, editing ? 'Change this SOP' : 'Add an SOP'),
    !sop && el('div', { class: 'field' }, el('small', {}, 'Start from an example and change it, or write your own.'), starters),
    el('label', { class: 'field' }, el('span', {}, 'What is it called?'), name),
    el('label', { class: 'field' }, el('span', {}, 'When does the team follow it?'), about),
    el('div', { class: 'field' },
      el('label', { class: 'field' }, el('span', {}, 'What are the steps?'), body),
      el('div', { class: 'row' }, el('button', { type: 'button', on: { click: () => pick.click() } }, icon('folder'), 'Bring in a Word file'), pick)),
    el('fieldset', { class: 'field' }, el('legend', {}, 'Who follows it?'), seats, told),
    wrong,
    el('div', { class: 'row end stick' },
      editing && el('button', { type: 'button', class: 'risky', on: { click: () => dropDialog(app, sop) } }, 'Take it out'),
      el('button', { type: 'button', on: { click: back } }, 'Cancel'),
      el('button', { type: 'submit', class: 'main' }, editing ? 'Save changes' : 'Put it in the handbook'))));
}

function dropDialog(app, sop) {
  const back = () => handbookDialog(app);
  app.dialog(() => el('div', { class: 'sheet small' },
    el('h2', {}, `Take out "${sop.name}"?`),
    el('p', {}, `The team stops following it.${app.state.preview ? '' : ' A copy stays in the office folder, under .office/sops.'}`),
    el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: () => sopDialog(app, sop) } }, 'Cancel'),
      el('button', { type: 'button', class: 'main danger', on: { click: async () => {
        try { await app.call('drop', { who: sop.id }); } catch { return; }
        await app.reload();
        back();
        app.note(`"${sop.name}" is out of the handbook.`);
      } } }, 'Take it out'))));
}

// Finds an SOP in a reply: a heading or a line in bold, and at least two numbered steps under it.
// What follows the steps comes along too, because it is often an exception that counts.
export function sopIn(text) {
  const lines = text.split('\n'), step = (l) => /^\s*(\*\*)?\d+[.)]\s/.test(l);
  const from = lines.findIndex(step), at = lines.slice(0, Math.max(from, 0)).findLastIndex((l) => /^\s*(#+\s|\*\*[^*]+\*\*:?\s*$)/.test(l));
  if (at < 0 || lines.filter(step).length < 2) return null;
  const rule = lines.findIndex((l, i) => i > from && /^\s*(-{3,}|\*{3,})\s*$/.test(l)), rest = lines.slice(at + 1, rule < 0 ? undefined : rule);
  const plain = (l) => l.replace(/^\s*#+\s*/, '').replace(/[*`]/g, '').trim(), when = (l) => /^\W*(when|use it when)\b[^:]*:/i.test(l);
  return {
    name: plain(lines[at]).replace(/^(SOP|Name)\s*:\s*/i, '').replace(/:$/, '').slice(0, 80),
    about: plain(rest.find(when) ?? '').replace(/^[^:]*:\s*/, '').slice(0, 240),
    who: [],
    body: rest.filter((l) => !when(l)).map((l) => l.replace(/[*`]{2,}/g, '')).join('\n').trim(),
  };
}
