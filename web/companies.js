// Ready-made companies: choosing one, letting it move in, and filling in the blanks in its handbook.
import { complain, el, icon } from './kit.js';

let list = null;
export async function companies() {
  if (!list) {
    const reply = await fetch('/api/companies').catch(() => null);
    list = reply?.ok ? await reply.json() : [];
  }
  return list;
}

// Faces are drawn in 3D, so a page full of them comes in a few at a time.
const queue = [];
function pump() {
  const begun = performance.now();
  while (queue.length && performance.now() - begun < 24) {
    const { app, p, pic } = queue.shift();
    if (pic.isConnected) pic.getContext('2d').drawImage(app.face(p, pic.width), 0, 0);
  }
  if (queue.length) requestAnimationFrame(pump);
}
export function soonFace(app, p, size) {
  const pic = el('canvas', { width: size, height: size, 'aria-hidden': 'true' });
  if (queue.push({ app, p, pic }) === 1) requestAnimationFrame(pump);
  return pic;
}

const picked = (all, id) => all.find((c) => c.id === id) ?? all[0];

// One card for each company. `want.company` is the one that is chosen.
function cards(app, all, want, changed) {
  return el('div', { class: 'companies' }, all.map((c) => el('label', { data: { id: c.id } },
    el('input', { type: 'radio', name: 'company', value: c.id, checked: c.id === want.company, on: { change: () => { want.company = c.id; changed?.(); } } }),
    el('span', { class: 'crew' }, c.team.map((p) => soonFace(app, p, 88))),
    el('b', {}, c.name), el('i', {}, c.about))));
}

const word = (c) => c.careful && el('p', { class: 'careful' }, el('b', {}, 'Good to know'), ` ${c.careful}`);

// The first question when the office opens for the first time.
export function companyStep(app, all, want, next) {
  const about = el('div', {}), wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const paint = () => { complain(wrong, ''); about.replaceChildren(...[want.company && word(picked(all, want.company))].filter(Boolean)); };
  paint();
  return el('form', { class: 'sheet', on: { submit: (e) => {
    e.preventDefault();
    if (want.company) next(); else complain(wrong, `Pick a team first. Not sure? Take "${all[0].name}". They do a bit of everything.`);
  } } },
    el('p', { class: 'stage' }, 'Step 1 of 3'),
    el('h2', {}, 'Welcome to your office'),
    el('p', { class: 'lead' }, 'Who should work here? Pick the team that is closest. You can add and fire people later, give them other names, or change the whole company.'),
    cards(app, all, want, paint), about,
    el('div', { class: 'row end stick' }, wrong, el('button', { type: 'submit', class: 'main' }, 'Next')));
}

// `then` runs between moving in and the first questions.
export async function moveIn(app, c, then) {
  await app.call('move', { who: c.id });
  await app.reload();
  await then?.();
  if (blanks(app.state.about)) fillIn(app, `${c.name} has moved in`);
  else app.note(`${c.name} has moved in.`);
}

export async function companyDialog(app) {
  const all = await companies(), s = app.state;
  if (all.length < 2) { app.note('There are no other companies in the "companies" folder.', true); return; }
  const now = s.company || 'office', want = { company: now }, more = el('div', { class: 'about-company' });
  const said = Object.values(s.chats).reduce((n, lines) => n + lines.length, 0);
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const go = el('button', { type: 'submit', class: 'main', disabled: true }, 'Choose a company');
  const paint = () => {
    const c = picked(all, want.company), same = c.id === now;
    go.disabled = same;
    go.textContent = same ? 'Choose a company' : `Move in: ${c.name}`;
    more.replaceChildren(...[
      el('ul', { class: 'people' }, c.team.map((p) => el('li', { title: p.about }, soonFace(app, p, 72), el('span', {}, el('b', {}, p.name), el('i', {}, p.role))))),
      c.sops.length > 0 && el('p', {}, el('b', {}, 'They bring these SOPs: '), `${c.sops.map((x) => x.name).join(', ')}.`),
      word(c),
      !same && el('p', { class: 'careful' }, el('b', {}, 'What happens'), ` The ${s.team.length === 1 ? 'person' : `${s.team.length} people`} here now stop working and wait under "Add a co-worker". Your chats, the notebooks, meetings and to-do list (${said === 1 ? '1 message' : `${said} messages`}, ${s.plan.length === 1 ? '1 job' : `${s.plan.length} jobs`}) and your handbook are put away. Your name, the choice of AI, the notice board${s.preview ? '' : ' and the shared folder'} stay. You can undo it on the notice board, until the next reset or change.`),
    ].filter(Boolean));
  };
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    const c = picked(all, want.company);
    go.disabled = true;
    try { await moveIn(app, c); } catch (err) { wrong.textContent = err.message; wrong.hidden = false; go.disabled = false; return; }
    if (!blanks(app.state.about)) shut();
  } } },
    el('h2', {}, 'Change company'),
    el('p', { class: 'lead' }, 'A whole team moves in, with its own way of working. If you only want one of them, choose "Add a co-worker" instead.'),
    cards(app, all, want, paint), more, wrong,
    el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), go)), { wide: true });
  paint();
}

// The handbook of a ready-made company has [blanks]. Here they are fields in the text itself.
const BLANK = /\[([^[\]\n]+)\]/g;
export const blanks = (text) => [...(text ?? '').matchAll(BLANK)].length;

export function fillIn(app, title = 'Tell them about your company') {
  const fields = [];
  const line = (t) => {
    const out = [];
    let at = 0;
    for (const m of t.matchAll(BLANK)) {
      const f = el('input', { type: 'text', placeholder: m[1], 'aria-label': m[1], maxLength: 300, size: Math.max(4, m[1].length + 1), on: { input: () => { f.size = Math.max(4, Math.min(44, (f.value || m[1]).length + 1)); count(); } } });
      fields.push({ f, was: m[0] });
      // A full stop or comma stays with its field, instead of starting the next line.
      const end = m.index + m[0].length, stop = /^[.,;:!?)]*/.exec(t.slice(end))[0];
      out.push(t.slice(at, m.index), el('span', {}, f, stop));
      at = end + stop.length;
    }
    return [...out, t.slice(at)];
  };
  const text = app.state.about, left = el('small', { role: 'status' }), wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const save = el('button', { type: 'submit', class: 'main' });
  const empty = () => fields.filter((x) => !x.f.value.trim()).length;
  const count = () => { const n = empty(); left.textContent = n ? `${n} of ${fields.length} still empty. The team does not know these things yet, so they have to ask you.` : 'All filled in.'; save.textContent = n && n < fields.length ? `Save, and leave ${n} empty` : 'Save'; complain(wrong, ''); };
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    if (empty() === fields.length) { complain(wrong, 'Nothing is filled in yet. Fill in what you know, or press Later.', fields[0].f); return; }
    let i = 0;
    const full = text.replace(BLANK, () => { const { f, was } = fields[i++]; return f.value.trim().replace(/[[\]]/g, '') || was; });
    try { await app.call('about', { text: full }); } catch (err) { wrong.textContent = err.message; wrong.hidden = false; return; }
    shut();
    app.note('Saved in the handbook. Everyone reads it before their next answer.');
  } } },
    el('h2', {}, title),
    el('p', { class: 'lead' }, 'Fill in what you know, so that they work for your company and not for just any company. The text goes in the handbook, and you can change it there.'),
    el('div', { class: 'blanks' }, text.split(/\n{2,}/).map((p) => el('p', {}, line(p)))),
    left,
    el('div', { class: 'row end stick' }, wrong, el('button', { type: 'button', on: { click: () => { shut(); app.note('That can wait. You find it in the handbook when you are ready.'); } } }, 'Later'), save)));
  count();
}

// People from the other companies, for whoever only needs one of them.
export function others(app, add) {
  const box = el('div', {});
  companies().then((all) => {
    if (!box.isConnected) return;
    const here = new Set([...app.state.team, ...app.state.bench].map((p) => p.id));
    const groups = all.map((c) => ({ c, team: c.team.filter((p) => !here.has(p.id)) })).filter((g) => g.team.length);
    if (!groups.length) return;
    box.replaceChildren(el('h3', {}, 'Or take one from another company'), ...groups.map(({ c, team }) => {
      const inside = el('ul', { class: 'bench' });
      return el('details', { class: 'more', on: { toggle: () => { if (!inside.childElementCount) inside.replaceChildren(...team.map((p) => el('li', {}, soonFace(app, p, 128), el('div', {}, el('b', {}, p.name), el('i', {}, p.role), el('p', {}, p.about)), el('button', { type: 'button', class: 'main', on: { click: () => add(p) } }, `Add ${p.name}`)))); } } },
        el('summary', {}, `${c.name} (${team.length})`), inside);
    }));
  });
  return box;
}

// A line in Settings with the company that is here now.
export function companyLine(app) {
  const name = el('b', {}, app.state.company ? '' : 'Small office');
  companies().then((all) => { name.textContent = (all.find((c) => c.id === app.state.company) ?? all[0])?.name ?? 'Small office'; });
  return el('div', { class: 'which' }, el('span', {}, 'Company: ', name), el('button', { type: 'button', class: 'plain', on: { click: () => companyDialog(app) } }, icon('people'), 'Change company'));
}
