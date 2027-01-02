// Interns: young people with a backpack who take small jobs off somebody's desk. A co-worker can ask
// you for one, or you get one for them. The mentor gives them work and checks it. Everyone in here is
// made up for AI Desk.
import { el, icon } from './kit.js';

export const MENTOR_ONLY = 1 << 8; // The bit in `wears` for the backpack (see world/draw.blood).

// `says` is how they introduce themselves, and `is` what they are like, for the AI.
const POOL = [
  { name: 'Kit', says: 'I brought my own stapler.', is: 'You like things in rows and labels on boxes, and you are secretly proud of your stapler.', looks: [0, 0x5a3a24, 0xf0c6a4, 0xe7c25a, 0x274b6d, 0, 0xdb5a42, 7] },
  { name: 'Noor', says: 'I read the manual. All of it.', is: 'You read everything to the end, even the small print, and you notice the page that is missing.', looks: [6, 0x2b2220, 0xcf9468, 0x9fc3cf, 0x3b3f45, 1, 0x6f5a8f, 0] },
  { name: 'Lou', says: 'Is there a wrong way to ask this?', is: 'You ask the question that everybody else was too shy to ask, and then you write the answer down.', looks: [3, 0x8a5a2c, 0xe3b08c, 0xdb5a42, 0x23302d, 0, 0xe7c25a, 1] },
  { name: 'Jia', says: 'Done. Was there more?', is: 'You are fast, so you have learned to read your own work once more before you hand it over.', looks: [1, 0x16110f, 0xf6d3b6, 0xf4efe2, 0x274b6d, 2, 0x2f7d6b, 2] },
  { name: 'Abe', says: 'My grandmother ran a shop. I can count.', is: 'You count everything twice, as your grandmother taught you behind the till of her shop.', looks: [5, 0x16110f, 0x6b4430, 0x6f5a8f, 0x274b6d, 1, 0xe7c25a, 4] },
  { name: 'Fern', says: 'I water the plants too, if you like.', is: 'You are gentle and steady. Long dull lists calm you down, and you treat each line with care.', looks: [4, 0x7c2f2c, 0xf0c6a4, 0x2f7d6b, 0x4a3b30, 0, 0xf0a8a0, 2] },
  { name: 'Tomo', says: 'I made a list of my lists.', is: 'You sort first and think later, and you always say how you sorted.', looks: [0, 0x2b2220, 0xe3b08c, 0x274b6d, 0x3b3f45, 1, 0xdb5a42, 0] },
  { name: 'Priya', says: 'I found three typing mistakes in the contract. Mine.', is: 'You see spelling mistakes from across the room, your own first, and you point them out kindly.', looks: [2, 0x16110f, 0xb97a56, 0xf0a8a0, 0x274b6d, 0, 0xe7c25a, 3] },
  { name: 'Ollie', says: 'I was told there would be biscuits.', is: 'You are cheerful, and honest about what you do not know yet.', looks: [3, 0xd9b46a, 0xf6d3b6, 0xe7c25a, 0x2b3a4a, 8, 0xdb5a42, 1] },
  { name: 'Zuri', says: 'Give me the boring one.', is: 'You like the jobs that nobody else wants, because you see at once whether they are finished.', looks: [3, 0x16110f, 0x4a2c1f, 0xdb5a42, 0x23302d, 2, 0xe7c25a, 6] },
  { name: 'Emre', says: 'I can be quiet for hours.', is: 'You say little and write short. When something looks odd, you speak up at once.', looks: [0, 0x16110f, 0xcf9468, 0x3f6f63, 0x3b3f45, 16, 0xe7c25a, 5] },
  { name: 'Birdie', says: 'I have a system. It has colours.', is: 'You give everything a group and a clear name, and you ask before you throw anything away.', looks: [1, 0xdb5a42, 0xf0c6a4, 0x6f5a8f, 0x274b6d, 1, 0x2f7d6b, 7] },
];
const KEYS = ['hair', 'hairColor', 'skin', 'top', 'bottom', 'wears', 'wearColor', 'keepsake'];

export const internOf = (app, id) => app.state.team.find((p) => p.mentor === id) ?? null;
export const canMentor = (app, p) => !!p && !p.mentor && !internOf(app, p.id);
const DESKS = 12, full = (app) => app.state.team.length >= DESKS;

// Whoever could have one: everyone who is no intern and has none.
export function askForIntern(app, id, wish) {
  const p = id && app.person(id), has = p && internOf(app, p.id);
  if (has) { app.note(`${p.name} has an intern already: ${has.name}.`); app.chat.show(has.id); return; }
  if (p?.mentor) { app.note(`${p.name} is an intern, and an intern cannot have one.`, true); return; }
  if (!app.state.team.some((q) => canMentor(app, q))) { app.note('Everyone who could look after an intern has one already.', true); return; }
  if (full(app)) { app.note('All twelve desks are taken. Someone has to leave first.', true); return; }
  internDialog(app, p?.id ?? '', wish);
}

function internDialog(app, id, wish = '') {
  const taken = new Set([...app.state.team, ...app.state.bench].map((p) => p.name.toLowerCase()));
  const order = POOL.filter((p) => !taken.has(p.name.toLowerCase())).sort(() => Math.random() - 0.5);
  if (!order.length) order.push({ ...POOL[Math.floor(Math.random() * POOL.length)], name: '' });
  const mentors = app.state.team.filter((p) => canMentor(app, p));
  let mentor = id || (mentors.find((p) => p.id === app.open) ?? mentors[0]).id, at = 0;
  const looks = {}, picture = el('div', { class: 'picture', 'aria-hidden': 'true' }), says = el('p', { class: 'says' }), facts = el('ul', { class: 'facts' }), head = el('h2', {}), go = el('button', { type: 'submit', class: 'main' });
  const name = el('input', { type: 'text', maxLength: 40, required: true, on: { input: () => tell() } });
  const jobs = el('textarea', { rows: 2, maxLength: 200, value: wish, placeholder: 'Sorts the receipts, tidies up lists, writes first drafts.' });
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const tell = () => {
    const m = app.person(mentor), brain = app.state.brains[mentor], who = name.value.trim() || 'They';
    head.textContent = id ? `An intern for ${m.name}` : 'Take on an intern';
    go.textContent = name.value.trim() ? `Take on ${name.value.trim()}` : 'Take them on';
    facts.replaceChildren(...[
      `${who === 'They' ? 'They do' : `${who} does`} small jobs for ${m.name} and for you. ${m.name} checks them.`,
      app.state.preview ? '' : 'Interns can read files at most, and never change one.',
      brain === 'claude' && !app.state.preview ? 'They think with Haiku, the AI that Claude has for simple tasks. Keep the hard questions for the others.' : '',
      brain === 'claude' || brain === 'chatgpt' ? 'Their answers, and each check, count towards your plan.' : '',
    ].filter(Boolean).map((t) => el('li', {}, t)));
  };
  const meet = () => {
    const p = order[at % order.length];
    KEYS.forEach((k, i) => { looks[k] = p.looks[i]; });
    looks.wears |= MENTOR_ONLY;
    name.value = p.name;
    says.textContent = `“${p.says}”`;
    tell();
  };
  const next = el('button', { type: 'button', hidden: order.length < 2, on: { click: () => { at += 1; meet(); } } }, 'Meet somebody else');
  meet();
  app.dialog((shut) => el('form', { class: 'sheet person intern', noValidate: true, on: { submit: async (e) => {
    e.preventDefault();
    const p = order[at % order.length], m = app.person(mentor), about = jobs.value.trim().replace(/\s+/g, ' ');
    if (!name.value.trim()) { wrong.textContent = 'Give them a name first.'; wrong.hidden = false; name.focus(); return; }
    if (!m) { wrong.textContent = 'Whoever should look after them is not here any more.'; wrong.hidden = false; return; }
    const person = {
      id: '', name: name.value.trim(), role: 'Intern', about: about || `Small routine jobs for ${m.name}.`, brain: m.brain, model: '', access: 'read', web: m.web, skills: [], desk: app.deskNear(m.desk),
      looks: { ...looks, wears: looks.wears & ~MENTOR_ONLY }, pitch: 1.1 + Math.random() * 0.25, rate: 1.05, ask: [`What can you do for ${m.name}?`, 'Put this list in order for me.'], mentor: m.id,
      persona: `This is your first job, and you are glad to be here. ${p.is}${about ? ` What you were taken on for: ${about}` : ''}`,
    };
    go.disabled = true;
    try { await app.call('hire', { person }); } catch (err) { wrong.textContent = err.message; wrong.hidden = false; go.disabled = false; return; }
    shut();
    app.note(`${person.name} is on the way in. ${m.name} shows them around.`);
  } } },
    el('aside', {}, picture, next),
    el('div', { class: 'fields' }, head, says,
      id ? null : el('label', { class: 'field' }, el('span', {}, 'Who looks after them?'), el('select', { on: { change: (e) => { mentor = e.target.value; tell(); } } }, mentors.map((p) => el('option', { value: p.id, selected: p.id === mentor }, `${p.name}, ${p.role.toLowerCase()}`)))),
      el('label', { class: 'field' }, el('span', {}, 'Name'), name),
      el('label', { class: 'field' }, el('span', {}, 'What should they help with?'), jobs, el('small', {}, 'You can leave this empty.')),
      facts, wrong,
      el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), go))), { wide: true });
  app.preview = (renderer, t) => renderer.live(picture, looks, 0xe7d9a8, { t, turn: 0.55 + Math.sin(t * 0.5) * 0.6, tall: 1.55 });
}

// The card under an answer in which somebody asks for an intern.
export function wishCard(app, l) {
  const root = el('div', { class: 'lesson' });
  let refused = false;
  const paint = () => {
    const p = app.person(l.who), name = app.known(l.who)?.name ?? 'They', has = p && internOf(app, l.who);
    const no = refused || app.state.log.some((e) => e.kind === 'nointern' && e.who === l.who), open = canMentor(app, p) && !no && !full(app);
    root.classList.toggle('open', open);
    root.replaceChildren(icon(open ? 'people' : has ? 'check' : 'close'), el('div', {},
      el('b', {}, open ? `${name} would like an intern` : has ? `${has.name} helps ${name} now` : no ? 'No intern for now' : full(app) ? 'No desk is free for an intern' : 'No intern'),
      el('p', {}, l.wants),
      open && el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'go', on: { click: () => askForIntern(app, l.who, l.wants) } }, 'Meet an intern'),
        el('button', { type: 'button', on: { click: (e) => { e.currentTarget.disabled = true; app.call('nointern', { who: l.who }).then(() => { refused = true; paint(); app.note(`${name} will not ask again. You can still get one from the menu in this chat.`); }).catch(paint); } } }, 'Not now')),
      has && el('button', { type: 'button', class: 'link', on: { click: () => app.chat.show(has.id) } }, `Talk to ${has.name}`)));
  };
  const heard = () => { if (root.isConnected) paint(); else document.removeEventListener('office', heard); };
  document.addEventListener('office', heard);
  paint();
  return root;
}
