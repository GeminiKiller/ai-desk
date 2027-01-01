// The first time the office opens: a team, your name and an AI, and then a check that it all works.
// Nothing counts as good only because somebody pressed Next.
import { companies, companyStep, moveIn } from './companies.js';
import { brainName, brains, chosen, tryOut } from './connect.js';
import { complain, el, icon } from './kit.js';

// What has been filled in so far, so that closing the window loses nothing.
let want = null;

export async function welcomeDialog(app) {
  const s = app.state.settings;
  // After a reset of only the settings there is a team already, and it should not be sent away by mistake.
  want ??= { first: true, brain: 'auto', command: s.command, company: app.state.log.length ? app.state.company || 'office' : '', boss: s.boss };
  const all = await companies();
  if (all.length < 2) you(app, all); else team(app, all);
}

// Opens one step. `build` gets the function that goes on to the next. Closing the window any other
// way leaves the set-up unfinished, and the page says so.
function step(app, build, { wide, left } = {}) {
  let on = false;
  const go = (next) => { on = true; next(); };
  app.dialog((shut) => build(go, shut), { wide, closed: () => {
    left?.();
    if (!on) app.note('The set-up is not finished yet. To go on with it, press "Finish the set-up" at the top.', true);
  } });
}

function team(app, all) {
  step(app, (go) => companyStep(app, all, want, () => go(() => you(app, all))), { wide: true });
}

function you(app, all) {
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const name = el('input', { type: 'text', value: want.boss, placeholder: 'Your name', maxLength: 40, autocomplete: 'given-name', on: { input: () => { want.boss = name.value; complain(wrong, ''); } } });
  want.changed = () => complain(wrong, '');
  const several = all.length > 1;
  step(app, (go) => el('form', { class: 'sheet', on: { submit: (e) => {
    e.preventDefault();
    const brain = chosen(app, want);
    if (!want.boss.trim()) complain(wrong, 'Type your name first. The team uses it when they talk to you.', name);
    else if (want.looked) complain(wrong, 'That one only works in the office on your own computer. To look around here, choose Practice mode.');
    else if (!brain) complain(wrong, 'Choose who does the thinking. No AI yet? Practice mode lets you look around, but nobody can do real work.');
    else if (brain === 'command' && !want.command.trim()) complain(wrong, 'Type the command first, or choose another AI.', e.target.querySelector('[aria-label=Command]'));
    else go(() => checks(app, all, brain));
  } } },
    el('p', { class: 'stage' }, several ? 'Step 2 of 3' : 'Step 1 of 2'),
    el('h2', {}, several ? 'You and your AI' : 'Welcome to your office'),
    !several && el('p', { class: 'lead' }, 'These are your co-workers. Click one to talk, and add more when you need them. Two questions first.'),
    el('label', { class: 'field' }, el('span', {}, 'What should the team call you?'), name),
    el('h3', {}, 'Which AI should they think with?'),
    brains(app, want),
    el('div', { class: 'row end stick' }, wrong,
      several && el('button', { type: 'button', on: { click: () => go(() => team(app, all)) } }, 'Back'),
      el('button', { type: 'submit', class: 'main' }, 'Check that it works'))));
}

// Each thing that has to work, with a tick, a cross or a word of caution.
const MARK = { good: ['check', 'Works'], bad: ['close', 'Does not work'], warn: ['alert', 'Look at this'], wait: ['', 'Checking'] };
export const row = (state, title, text) => el('li', { data: { state } }, el('span', { class: 'mark', role: 'img', 'aria-label': MARK[state][1] }, MARK[state][0] && icon(MARK[state][0])), el('div', {}, el('b', {}, title), el('p', {}, text)));

function thinker(brain, t) {
  const title = brain === 'practice' ? 'No AI' : brain === 'command' ? 'Your own program' : brainName(brain);
  if (brain === 'practice') return ['warn', title, 'Everyone follows a script, so nobody can do real work. You can connect an AI later, under Settings.'];
  if (!t.done) return ['wait', title, brain === 'command' ? 'Asking a test question. The first answer can take up to 90 seconds.' : 'Asking a test question. It counts as one answer from your plan, and can take up to 90 seconds.'];
  if (t.trouble) return ['bad', title, `${t.trouble}${t.asked ? '' : ' The steps show you how, one by one.'}`];
  if (!/^\W*ready\b/i.test(t.said)) return ['warn', title, `It was asked to say "ready", and this came back: "${t.said}". If that looks like an error, press Back.`];
  return ['good', title, `It answered the test question: "${t.said}"`];
}

function checks(app, all, brain) {
  const c = all.find((x) => x.id === want.company), here = () => !c || c.id === (app.state.company || 'office'), many = here() ? app.state.team.length : c.team.length;
  const list = el('ul', { class: 'checks', 'aria-live': 'polite' }), lead = el('p', { class: 'lead' });
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const main = el('button', { type: 'submit', class: 'main' }), without = el('button', { type: 'button', on: { click: () => { want.brain = brain = 'practice'; run(); } } }, 'Go on without an AI');
  let stop = null, passed = false, lost = false;

  const paint = (t) => {
    const ai = thinker(brain, t), saved = t.saved || t.done;
    const files = app.state.preview
      ? app.state.account === 'account' ? ['good', 'Saving', 'Your Claude account remembers the office, also for your other devices. Nobody else who opens this page can read it. You can switch that off in Settings.']
        : (t.disk ? ['warn', 'Saving', t.disk] : ['good', 'Saving', 'This browser remembers the office for your next visit.'])
      : !saved ? ['wait', 'Saving', 'Trying to save a file.'] : t.disk ? ['bad', 'Saving', t.disk] : ['good', 'Saving', 'The office can keep its files on this computer.'];
    const shared = app.state.preview ? null
      : !saved ? ['wait', 'Shared folder', 'Trying to save a file.'] : t.shared ? ['warn', 'Shared folder', t.shared] : ['good', 'Shared folder', 'The team can put files there for you.'];
    const rows = [['good', 'You and your team', `They call you ${want.boss.trim()}. ${c ? `${c.name}, with ` : ''}${many === 1 ? '1 person' : `${many} people`}.`], files, shared, ai].filter(Boolean);
    list.replaceChildren(...rows.map((r) => row(...r)));
    const bad = rows.some((r) => r[0] === 'bad');
    passed = !!t.done && !bad;
    // Asking again does not help while the AI is not here or not signed in. The steps do.
    lost = ai[0] === 'bad' && files[0] !== 'bad' && !t.asked;
    main.disabled = !t.done;
    main.textContent = !t.done ? 'Checking' : lost ? 'Show me the steps' : bad ? 'Check again' : brain === 'practice' ? 'Go on without an AI' : 'Meet the team';
    without.hidden = !(t.done && ai[0] === 'bad' && files[0] !== 'bad');
    lead.textContent = !t.done ? 'One moment. The office tries everything once.' : bad ? 'Something does not work yet.' : rows.some((r) => r[0] === 'warn') ? 'You can go on, but read the yellow part first.' : 'Everything works.';
  };
  const run = () => { complain(wrong, ''); stop?.(); paint({}); stop = tryOut(app, brain, want.command, paint); };

  step(app, (go, shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    if (lost) { go(() => you(app, all)); return; }
    if (!passed) { run(); return; }
    main.disabled = true;
    const save = () => app.call('settings', { ...app.state.settings, brain, command: want.command.trim(), boss: want.boss.trim(), welcomed: true });
    const done = () => { go(() => {}); want = null; };
    try {
      if (!here()) { await moveIn(app, c, async () => { await save(); done(); }); return; }
      await save();
      done();
      shut();
      app.note('The set-up is done. Click somebody to say hello.');
    } catch (err) { complain(wrong, err.message); main.disabled = false; }
  } } },
    el('p', { class: 'stage' }, all.length > 1 ? 'Step 3 of 3' : 'Step 2 of 2'),
    el('h2', {}, 'Does it all work?'), lead, list,
    el('div', { class: 'row end stick' }, wrong, el('button', { type: 'button', on: { click: () => go(() => you(app, all)) } }, 'Back'), without, main)),
  { left: () => stop?.() });
  run();
}
