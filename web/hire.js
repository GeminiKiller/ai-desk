// Adding a co-worker, or changing one. Ready-made people take one click. Making your own is a form
// in plain words, with the person standing beside it.
import { el, icon } from './kit.js';
import { brainName } from './connect.js';
import { others } from './companies.js';
import { askForIntern, canMentor } from './interns.js';

const HAIR = ['Short', 'Bob', 'Bun', 'Curls', 'Long', 'Quiff', 'Headscarf', 'Bald'];
const WEARS = ['Glasses', 'Headphones', 'Cap', 'Beanie', 'Scarf', 'Tie', 'Badge', 'Apron'];
const KEEPSAKES = ['Books', 'Rubber duck', 'Cactus', 'Camera', 'Abacus', 'Radio', 'Trophy', 'Fishbowl'];
const SKIN = [0xf6d3b6, 0xf0c6a4, 0xe3b08c, 0xcf9468, 0xb97a56, 0x8a5a3c, 0x6b4430, 0x4a2c1f];
const HAIR_COLOURS = [0x16110f, 0x2b2220, 0x5a3a24, 0x8a5a2c, 0xb98545, 0xd9b46a, 0x7c2f2c, 0x8d8f94, 0xefe0c8, 0x2f7d6b, 0xdb5a42, 0x6f5a8f];
const CLOTH = [0x2f7d6b, 0xdb5a42, 0xe7c25a, 0xf0a8a0, 0x9fc3cf, 0x274b6d, 0x6f5a8f, 0xf4efe2, 0x3f6f63, 0x4a3b30, 0x23302d, 0x3b3f45];

const ACCESS = [
  ['talk', 'Only talk', 'Sees nothing on this computer. You paste in what they need.'],
  ['read', 'Read the shared folder', 'Can open the files you put there, but not change them.'],
  ['write', 'Read and change files there', 'Can also make and edit files in the shared folder. Changes to a file that is already there wait for your yes, unless you turned that off in Settings.'],
  ['full', 'Run programs on this computer', 'Can do nearly anything you can, without asking first. Only for people who know what that means.'],
];

const TRAITS = {
  Patient: 'You are patient. You explain things twice without sighing.',
  Direct: 'You are direct. You say what you think, bad news first.',
  Funny: 'You have a dry sense of humour, and you know when to leave it out.',
  Careful: 'You are careful. You check before you claim, and you say what you did not check.',
  Upbeat: 'You are upbeat. You look for what can be done today.',
  Curious: 'You are curious. You ask one good question before you start.',
  Brief: 'You are brief. If one sentence will do, you write one sentence.',
  Strict: 'You have high standards. You do not call something good when it is only fine.',
};

const any = (list) => list[Math.floor(Math.random() * list.length)];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const randomLooks = () => ({
  hair: Math.floor(Math.random() * 8), hairColor: any(HAIR_COLOURS.slice(0, 9)), skin: any(SKIN), top: any(CLOTH), bottom: any(CLOTH.slice(5)),
  wears: Math.random() < 0.7 ? 1 << Math.floor(Math.random() * 8) : 0, wearColor: any(CLOTH), keepsake: Math.floor(Math.random() * 8),
});

// `good` is for an intern who becomes a co-worker like the others.
export function hireDialog(app, { edit, desk, good } = {}) {
  if (edit && good) form(app, { ...structuredClone(edit), mentor: '', role: '', model: '', about: '' }, true, true);
  else if (edit) form(app, structuredClone(edit), true);
  else choose(app, desk);
}

// What the log says about someone who used to work here.
function fired(app, p) {
  const last = app.state.log.findLast((e) => e.who === p.id);
  if (last?.kind !== 'fired') return null;
  const day = new Date(last.at).toLocaleDateString([], { dateStyle: 'medium' });
  if (p.mentor) return `The internship ended on ${day}.`;
  return last.why ? `Fired on ${day}. Reason: ${last.why}` : `Fired on ${day}.`;
}

function choose(app, desk) {
  app.dialog((shut) => {
    const add = async (p) => {
      const mentor = canMentor(app, app.person(p.mentor)) ? p.mentor : '';
      try { await app.call('hire', { person: { ...p, mentor, desk: desk ?? p.desk } }); } catch { return; }
      shut();
      app.note(`${p.name} is on the way in.`);
    };
    return el('div', { class: 'sheet' },
      el('h2', {}, 'Add a co-worker'),
      el('button', { type: 'button', class: 'own', on: { click: () => form(app, blank(desk), false) } }, icon('plus'), el('span', {}, el('b', {}, 'Make your own'), el('i', {}, 'Give them a name, a job, skills and a look.'))),
      el('button', { type: 'button', class: 'own calm', on: { click: () => askForIntern(app) } }, icon('people'), el('span', {}, el('b', {}, 'Take on an intern'), el('i', {}, 'For small jobs. One of the team looks after them and checks their work.'))),
      app.state.bench.length > 0 && [
        el('h3', {}, 'Or bring in someone who is ready to start'),
        el('ul', { class: 'bench' }, app.state.bench.map((p) => el('li', {}, app.face(p, 128),
          el('div', {}, el('b', {}, p.name), el('i', {}, p.role), el('p', {}, fired(app, p) ?? p.about)),
          el('button', { type: 'button', class: 'main', on: { click: () => add(p) } }, fired(app, p) ? `Hire ${p.name} back` : `Add ${p.name}`)))),
      ],
      others(app, add));
  }, { wide: true });
}

const blank = (desk) => ({
  id: '', name: '', role: '', about: '', brain: '', model: '', access: 'read', web: false, skills: [], desk: desk ?? 99, looks: randomLooks(),
  pitch: 0.8 + Math.random() * 0.4, rate: 1, ask: [], persona: '',
});

// The fields for how somebody looks. They change `looks` itself, and `fill` shows it again after it
// was changed elsewhere. Without `desk` there is nothing on a desk to choose.
export function looksEditor(looks, { desk = true } = {}) {
  const swatches = (label, key, list) => {
    const row = el('div', { class: 'swatches', role: 'group', 'aria-label': label });
    const paint = () => row.replaceChildren(...list.map((c) => el('button', { type: 'button', 'aria-label': `${label} ${hex(c)}`, 'aria-pressed': looks[key] === c, style: `--c:${hex(c)}`, on: { click: () => { looks[key] = c; paint(); } } })),
      el('input', { type: 'color', 'aria-label': `${label}, any colour`, title: 'Any colour', value: hex(looks[key]), on: { input: (e) => { looks[key] = parseInt(e.target.value.slice(1), 16); for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', 'false'); } } }));
    paint();
    return el('div', { class: 'field' }, el('span', {}, label), row);
  };
  const options = (label, key, names) => el('label', { class: 'field' }, el('span', {}, label), el('select', { on: { change: (e) => { looks[key] = +e.target.value; } } }, names.map((n, i) => el('option', { value: i, selected: looks[key] === i }, n))));

  const looksPart = el('div', { class: 'looks' });
  const fillLooks = () => looksPart.replaceChildren(
    desk ? el('div', { class: 'pair' }, options('Hair', 'hair', HAIR), options('On the desk', 'keepsake', KEEPSAKES)) : options('Hair', 'hair', HAIR),
    swatches('Hair colour', 'hairColor', HAIR_COLOURS), swatches('Skin', 'skin', SKIN), swatches('Top', 'top', CLOTH), swatches('Trousers', 'bottom', CLOTH),
    el('div', { class: 'field' }, el('span', {}, 'Wears'), el('div', { class: 'chips' }, WEARS.map((n, i) => el('button', { type: 'button', 'aria-pressed': !!(looks.wears >> i & 1), on: { click: (e) => { looks.wears ^= 1 << i; e.currentTarget.setAttribute('aria-pressed', !!(looks.wears >> i & 1)); } } }, n)))),
    swatches('Colour of what they wear', 'wearColor', CLOTH));
  fillLooks();
  return { part: looksPart, fill: fillLooks };
}

function form(app, p, editing, good) {
  const looks = p.looks;
  const field = (label, control, help) => el('label', { class: 'field' }, el('span', {}, label), control, help && el('small', {}, help));
  const text = (key, props) => el('input', { type: 'text', value: p[key], on: { input: (e) => { p[key] = e.target.value; } }, ...props });
  const box = (label, on, fn, help, type = 'checkbox', name) => el('label', { class: 'pick' },
    el('input', { type, name, checked: on, on: { change: (e) => fn(e.target.checked) } }), el('span', {}, el('b', {}, label), help && el('i', {}, help)));

  const persona = el('textarea', { rows: 5, value: p.persona, on: { input: (e) => { p.persona = e.target.value; } }, placeholder: 'You spent ten years in a busy kitchen. You are calm, quick and a little sarcastic. You care about ...' });
  const traits = el('div', { class: 'chips' }, Object.entries(TRAITS).map(([name, line]) => el('button', { type: 'button', on: { click: () => {
    if (!p.persona.includes(line)) p.persona = `${p.persona.trimEnd()}${p.persona.trim() ? ' ' : ''}${line}`;
    persona.value = p.persona;
  } } }, name)));

  const skillList = el('div', { class: 'picks two' });
  const fillSkills = () => skillList.replaceChildren(...app.state.skills.map((s) => box(s.name, p.skills.includes(s.id), (on) => { p.skills = on ? [...p.skills, s.id] : p.skills.filter((x) => x !== s.id); }, s.about)));
  fillSkills();

  const { part: looksPart, fill: fillLooks } = looksEditor(looks);

  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const fail = (m) => { wrong.textContent = m; wrong.hidden = false; wrong.scrollIntoView({ block: 'nearest' }); };
  const picture = el('div', { class: 'picture', 'aria-hidden': 'true' });

  app.dialog((shut) => {
    const save = async (e) => {
      e.preventDefault();
      p.name = p.name.trim(); p.role = p.role.trim();
      if (!p.name) { fail('Give them a name first.'); return; }
      if (!p.role && good) { fail('Say what their job is now.'); return; }
      if (!p.role) p.role = 'Co-worker';
      if (p.persona.length > 20000) { fail('That description is very long. Keep it under 20,000 characters.'); return; }
      try { await app.call('hire', { person: p, replacing: editing }); } catch (err) { fail(err.message); return; }
      shut();
      app.note(good ? `${p.name} is one of the team now.` : editing ? `${p.name} is up to date.` : `${p.name} is on the way in.`);
    };
    return el('form', { class: 'sheet person', on: { submit: save }, noValidate: true },
      el('aside', {}, picture, el('button', { type: 'button', on: { click: () => { Object.assign(looks, randomLooks()); fillLooks(); } } }, 'Surprise me')),
      el('div', { class: 'fields' },
        el('h2', {}, good ? `Take ${p.name} on for good` : editing ? `Change ${p.name}` : 'Make your own co-worker'),
        good && el('p', { class: 'lead' }, `${p.name} gets a job of their own, works without a mentor, and uses the same AI as the rest of the office. Say what the job is.`),
        el('div', { class: 'pair' },
          field('Name', text('name', { placeholder: 'Lina', maxLength: 40, autofocus: !editing && !good })),
          field('Job', text('role', { placeholder: 'Recipe tester', maxLength: 60, autofocus: !!good }))),
        field('What do they help with?', text('about', { placeholder: 'Turns what is in the fridge into dinner.', maxLength: 200 }), 'One sentence. The rest of the team reads this to know what to ask them.'),
        el('fieldset', {}, el('legend', {}, 'What are they like?'), traits, persona, el('small', {}, 'Tap a word to add it, or write it yourself. Speak to them as "you".')),
        el('fieldset', {}, el('legend', {}, 'Skills'), skillList, newSkill(app, (id) => { p.skills.push(id); fillSkills(); }, fail)),
        el('fieldset', {}, el('legend', {}, 'What may they do?'),
          !app.state.preview && el('div', { class: 'picks' }, ACCESS.slice(0, p.mentor ? 2 : 4).map(([id, label, help]) => box(label, p.access === id, () => { p.access = id; }, help, 'radio', 'access'))),
          box('Search the web', p.web, (on) => { p.web = on; }, 'Looks things up and gives you the links.')),
        el('fieldset', {}, el('legend', {}, 'Looks'), looksPart),
        !app.state.preview && el('details', { class: 'more' }, el('summary', {}, 'More choices'),
          el('div', { class: 'pair' },
            field('Which AI answers for them', el('select', { on: { change: (e) => { p.brain = e.target.value; } } }, [['', 'Same as the office'], ['claude', 'Claude'], ['chatgpt', 'ChatGPT'], ['command', brainName('command')], ['practice', 'Practice mode']].map(([v, n]) => el('option', { value: v, selected: p.brain === v }, n)))),
            field('Model', text('model', { placeholder: 'The usual one', maxLength: 80 }), 'Leave this empty unless you know the name of the model you want.'))),
        wrong,
        el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'submit', class: 'main' }, good ? `Take ${p.name} on` : editing ? 'Save changes' : 'Add to the team'))));
  }, { wide: true });
  app.preview = (renderer, t) => renderer.live(picture, looks, 0xb7d3c4, { t, turn: Math.sin(t * 0.5) * 0.45, tall: 1.55 });
}

function newSkill(app, added, fail) {
  const s = { id: '', name: '', about: '', body: '' };
  const keep = (key) => ({ on: { input: (e) => { s[key] = e.target.value; } } });
  const root = el('details', { class: 'more' }, el('summary', {}, 'Write a new skill'),
    el('div', { class: 'newskill' },
      el('label', { class: 'field' }, el('span', {}, 'What is it called?'), el('input', { type: 'text', placeholder: 'Test a recipe', maxLength: 60, ...keep('name') })),
      el('label', { class: 'field' }, el('span', {}, 'When is it useful?'), el('input', { type: 'text', placeholder: 'When a recipe has to work the first time.', maxLength: 200, ...keep('about') })),
      el('label', { class: 'field' }, el('span', {}, 'How is it done, step by step?'), el('textarea', { rows: 5, placeholder: '1. Read the whole recipe first.\n2. Check that the amounts fit the number of people.\n3. ...', ...keep('body') })),
      el('button', { type: 'button', on: { click: async () => {
        const before = new Set(app.state.skills.map((x) => x.id));
        document.addEventListener('office', function done() {
          const fresh = app.state.skills.find((x) => !before.has(x.id));
          if (!fresh) return;
          document.removeEventListener('office', done);
          added(fresh.id);
          root.open = false;
        });
        try { await app.call('teach', s); } catch (e) { fail(e.message); }
      } } }, 'Save this skill')));
  return root;
}
