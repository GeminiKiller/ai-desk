// The team at work by itself: the panel that starts it, what it says while it runs and when it has
// ended, and the coffee break when an AI plan is used up. Also the small marks on a card that go with
// it: urgent, when it is due, what the check said and why a try failed.
import { el, icon, prose, plain } from './kit.js';
import { DOING } from './world.js';
import { dayOf, noon } from './dates.js';

const corner = el('section', { id: 'pause', 'aria-label': 'Coffee break', hidden: true });
document.body.append(corner);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const AI = { claude: 'Claude', chatgpt: 'ChatGPT' };
const AMOUNTS = [5, 10, 20, 50, 100];

// A moment as people say it: "15:45", "Monday 15:45" or "12 January 15:45".
export function clockOf(at) {
  const d = new Date(at), time = d.toLocaleTimeString([], { timeStyle: 'short' }), days = dayOf(at) - dayOf(Date.now());
  return days === 0 ? time : days > 0 && days < 7 ? `${d.toLocaleDateString('en', { weekday: 'long' })} ${time}` : `${d.toLocaleDateString('en', { day: 'numeric', month: 'long' })} ${time}`;
}

// The break that someone has, because the plan of their AI is used up. Whoever still writes, has an
// answer for you or has a question is not on a break.
export function breakOf(app, id) {
  const b = (app.state.breaks ?? []).find((x) => x.brain === app.state.brains[id]);
  return b && app.status(id).doing <= DOING.thinking ? b : null;
}
export const breakWords = (b) => (b.over ? 'The break is over' : `Coffee break until ${clockOf(b.until)}`);

// How much of an AI plan is used, as the AI says it.
const gaugeWords = (app) => (app.state.gauges ?? []).filter((g) => AI[g.brain] && g.until * 1000 > Date.now()).map((g) => `${g.used}% of this ${g.span === 'session' && g.brain === 'claude' ? '5-hour session' : g.span} on ${AI[g.brain]}`).join(', ');

export const resumeTick = (app) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: !!app.state.settings.resume, on: { change: (e) => { app.state.settings.resume = e.target.checked; app.quiet('settings', { ...app.state.settings, resume: e.target.checked }); } } }),
  el('span', {}, el('b', {}, 'After a coffee break, go on by themselves'), 'When your AI plan is used up, the team waits until it can be used again. Off, you are asked first.'));

// The card in the corner of the office during a break.
export function breakCard(app) {
  const s = app.state, b = s.breaks?.[0];
  corner.hidden = !b || !s.settings.welcomed;
  if (corner.hidden) { corner.dataset.key = ''; return; }
  const name = AI[b.brain] ?? 'AI', out = s.team.filter((p) => s.brains[p.id] === b.brain).length;
  const key = JSON.stringify([b, out, s.team.length, s.settings.resume]);
  if (corner.dataset.key === key) return;
  corner.dataset.key = key;
  const wake = (text, kind) => el('button', { type: 'button', class: kind, on: { click: () => app.quiet('run', { act: 'wake' }) } }, text);
  corner.replaceChildren(
    el('div', { class: 'top' }, el('b', {}, breakWords(b))),
    el('p', {}, b.over ? `Your ${name} plan can be used again. What was asked is still on their desks.`
      : `Your ${name} plan is used up for now, so ${out === s.team.length ? 'the team waits' : `${many(out, 'person waits', 'people wait')}`}. What was asked stays on their desks.${b.sure ? '' : ` ${name} did not say until when, so the office tries again then.`}`),
    b.over ? null : el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: !!s.settings.resume, on: { change: (e) => { s.settings.resume = e.target.checked; app.quiet('settings', { ...s.settings, resume: e.target.checked }); } } }), el('span', {}, 'Go on by themselves then')),
    el('div', { class: 'acts' }, b.over ? wake('Go on', 'go') : wake('Try now', '')));
}

// Who checks, and who hands out cards, if you choose nobody else.
const CHECKS = [/^checker/i, /check/i, /tester|review|audit|proof|quality/i, /risk|small-print/i, /editor/i], LEADS = [/manager/i, /\blead\b|coordinator/i, /planner/i];
const first = (app, roles, but) => { for (const about of roles) { const p = app.state.team.find((x) => x.id !== but && !x.mentor && about.test(x.role)); if (p) return p; } return null; };
export const checkerOf = (app, but = '') => first(app, CHECKS, but);
const leadOf = (app) => first(app, LEADS, '');

// The button and the panel. `node` stands above the cards, `button` in the heading.
export function runPanel(app) {
  const s = () => app.state, node = el('div', { class: 'run', hidden: true }), known = JSON.parse(localStorage.getItem('run') ?? '{}');
  const want = { most: AMOUNTS.includes(known.most) ? known.most : 20, checker: known.checker, lead: true };
  let asking = false, shown = '';
  const button = el('button', { type: 'button', class: 'rungo', 'aria-expanded': 'false', on: { click: () => { asking = !asking; if (asking && s().run.why) s().run.why = ''; paint(); if (asking) node.querySelector('select, button')?.focus({ preventScroll: true }); } } }, icon('play'), 'Run the board');
  const act = async (b, body) => { if (b.ariaBusy) return; b.ariaBusy = 'true'; try { await app.call('run', body); } catch { /* the office has said why */ } b.ariaBusy = null; };
  const does = (text, body, kind = '') => el('button', { type: 'button', class: kind, on: { click: (e) => act(e.currentTarget, body) } }, text);
  const ready = () => { const todo = s().plan.filter((t) => t.state === 'todo'); return { named: todo.filter((t) => app.person(t.who)), free: todo.filter((t) => !app.person(t.who)) }; };
  const checker = () => (want.checker === '' ? null : app.person(want.checker) ?? checkerOf(app));

  // What it will take, in words.
  function price() {
    const { named, free } = ready(), n = named.length + (want.lead && leadOf(app) ? free.length : 0), c = checker(), least = n + (c ? n : 0);
    if (!n) return 'There is no card to start yet. Write one below, and say who does it.';
    const paid = [...named.map((t) => t.who), c?.id].some((id) => AI[s().brains[id]]);
    return `${many(n, 'card is', 'cards are')} waiting. That takes at least ${many(least, 'answer')}${paid ? ' from your AI plan' : ''}${c ? ', one for the work and one for the check of each' : ''}.${least > want.most ? ` It stops after ${want.most}, before all of them are done.` : ''}`;
  }

  function ask() {
    const say = el('p', { class: 'runcost' }), { free } = ready(), lead = leadOf(app), c = checker();
    const tell = () => { say.textContent = price(); };
    const field = (name, control, more) => el('label', { class: 'field' }, el('span', {}, name), control, more && el('small', {}, more));
    const most = el('select', { on: { change: (e) => { want.most = +e.target.value; tell(); } } }, AMOUNTS.map((n) => el('option', { value: n, selected: n === want.most }, `${n} answers`)));
    const who = el('select', { on: { change: (e) => { want.checker = e.target.value; tell(); } } }, s().team.filter((p) => !p.mentor).map((p) => el('option', { value: p.id, selected: p.id === c?.id }, `${p.name}, ${p.role.toLowerCase()}`)), el('option', { value: '', selected: !c }, 'Nobody, I look at it myself'));
    tell();
    const start = el('button', { type: 'button', class: 'go', on: { click: async (e) => {
      const b = e.currentTarget, by = checker();
      localStorage.setItem('run', JSON.stringify({ most: want.most, checker: want.checker }));
      await act(b, { act: 'start', most: want.most, checker: by?.id ?? '', lead: want.lead && free.length && lead ? lead.id : '' });
    } } }, 'Start working');
    const gauge = gaugeWords(app);
    return [
      el('div', {}, el('h3', {}, 'Let the team work through the board'), el('p', {}, 'Everyone takes their next card by themselves, the urgent ones first. A card that fails gets a second try. When something needs you, it waits in the red column, and only you tick work off.')),
      el('div', { class: 'runask' },
        field('Start nothing new after', most, 'What has begun is still finished, so it can be a few more.'),
        field('Who checks the work first', who, 'What is not right goes back once, before you see it.'),
        free.length > 0 && lead && el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: want.lead, on: { change: (e) => { want.lead = e.target.checked; tell(); } } }),
          el('span', {}, el('b', {}, free.length === 1 ? `${lead.name} hands out the card with nobody’s name on it` : `${lead.name} hands out the ${free.length} cards with nobody’s name on them`), `Or does ${free.length === 1 ? 'it' : 'them'} themselves, if nobody fits better.`)),
        resumeTick(app)),
      say, s().paying && [...Object.values(s().brains)].includes('claude') && el('p', { class: 'kbdoubt' }, el('b', {}, 'Your Claude plan is used up. '), 'You have switched on that you can go on after that, so Claude charges extra for every answer now.'), gauge && el('p', { class: 'rungauge' }, `Used so far: ${gauge}.`),
      el('div', { class: 'runacts' }, start, el('button', { type: 'button', class: 'link', on: { click: () => { asking = false; paint(); button.focus(); } } }, 'Not now')),
    ];
  }

  function going() {
    const r = s().run, b = s().breaks?.[0], ask = s().plan.filter((t) => t.state === 'asks' && t.who !== 'you' && app.person(t.who)), busy = s().plan.some((t) => t.state === 'doing'), c = app.person(r.checker);
    const head = b && !s().team.some((p) => [DOING.working, DOING.talking].includes(app.status(p.id).doing)) ? breakWords(b) : r.last || r.used >= r.most ? 'They finish what they have begun' : !busy && ask.length ? `Waiting for your answer to ${ask.map((t) => app.person(t.who).name).join(' and ')}` : 'The team is working by itself';
    const meter = el('i', { class: 'runbar' }, el('i')); meter.firstChild.style.width = `${Math.min(100, (r.used / r.most) * 100)}%`;
    return [
      el('div', { class: 'runnow' }, el('b', { role: 'status' }, head), el('span', {}, [`${r.used} of ${r.most} answers`, `${many(r.did, 'card')} finished`, r.back > 0 && `${r.back} sent back${c ? ` by ${c.name}` : ''}`].filter(Boolean).join(' · ')), meter),
      el('div', { class: 'runacts' }, b?.over && does('Go on', { act: 'wake' }, 'go'), !r.last && does('Stop after these', { act: 'last' }), does('Stop now', { act: 'halt' }, 'bad')),
    ];
  }

  function ended() {
    const r = s().run, left = ready().named.length, yours = s().plan.filter((t) => t.state === 'ready' || t.state === 'asks').length;
    const head = { done: 'The team is done', full: `Stopped after ${many(r.used, 'answer')}, as you set`, you: 'Stopped', limit: 'Stopped at your daily limit', paid: 'Stopped, because your Claude plan is used up, and every answer now costs extra', failed: 'Stopped, because three answers in a row failed', closed: 'The office was closed while the team was working' }[r.why] ?? 'Stopped';
    const text = [r.why === 'failed' && plain(r.said).slice(0, 260), r.why === 'limit' && r.said, `${many(r.did, 'card')} finished with ${many(r.used, 'answer')}.`, yours > 0 && `${many(yours, 'card waits', 'cards wait')} for you.`, left > 0 && `${many(left, 'card is', 'cards are')} not started.`].filter(Boolean).join(' ');
    return [
      el('div', { class: 'runnow' }, el('b', { role: 'status' }, head), el('span', {}, text)),
      el('div', { class: 'runacts' }, left > 0 && r.why !== 'limit' && does({ failed: 'Try again', paid: 'Go on and pay' }[r.why] ?? 'Go on', { act: 'start', most: r.most, checker: app.person(r.checker) ? r.checker : '', lead: app.person(r.lead) ? r.lead : '' }, 'go'), does('Close', { act: 'clear' }, 'link')),
    ];
  }

  function paint() {
    const r = s().run ?? {}, mode = r.on ? 'on' : asking ? 'ask' : r.why ? 'end' : '';
    if (r.on) asking = false;
    button.hidden = !!r.on;
    button.setAttribute('aria-expanded', String(mode === 'ask'));
    const { named, free } = ready();
    const key = JSON.stringify(mode === 'ask' ? [mode, s().team.map((p) => [p.id, p.name, p.role]), free.length, named.length] : mode ? [mode, r, s().breaks, s().plan.map((t) => [t.id, t.state]), s().team.map((p) => [p.name, app.status(p.id).doing])] : [mode]);
    if (key === shown) return;
    shown = key;
    const at = node.contains(document.activeElement) && document.activeElement.textContent;
    node.hidden = !mode;
    node.dataset.mode = mode;
    node.replaceChildren(...({ on: going, ask, end: ended }[mode]?.() ?? []).filter(Boolean));
    if (at) ([...node.querySelectorAll('button')].find((b) => b.textContent === at) ?? node.querySelector('button'))?.focus({ preventScroll: true });
  }
  return { node, button, paint };
}

// When a card is due, in words, and how pressing that is.
export function dueWords(t) {
  if (!t.due || t.state === 'done') return null;
  const days = t.due - dayOf(Date.now());
  return { days, text: days < 0 ? `${many(-days, 'day')} late` : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due ${noon(t.due).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })}` };
}

// The small labels on a card.
export const badges = (t) => {
  const due = dueWords(t), all = [t.urgent && t.state !== 'done' && el('em', { class: 'kbhot' }, 'Urgent'), due && el('em', { class: due.days <= 0 ? 'kbhot' : 'kbdue' }, due.text)].filter(Boolean);
  return all.length ? el('span', { class: 'kbmarks' }, all) : null;
};

// What the check said about finished work, or why the last try failed.
export function verdict(app, t, whole) {
  if (t.state === 'todo' && t.trouble) return el('p', { class: 'kbdoubt' }, el('b', {}, t.tries > 1 ? `Did not work ${t.tries} times. ` : 'Did not work. '), plain(t.trouble).slice(0, whole ? 900 : 180));
  if (t.state !== 'ready' || (!t.verdict && !t.fine)) return null;
  const c = app.known(t.checker), name = c?.name ?? 'The one who checked';
  if (t.fine) return el('div', { class: 'kbfine' }, icon('check'), el('div', {}, el('b', {}, `${name} checked it: fine`), whole && t.verdict && prose(t.verdict)));
  return el('div', { class: 'kbdoubt' }, el('b', {}, t.checker ? `${name} does not say that it is fine. ` : 'Not checked. '), whole ? prose(t.verdict) : el('span', {}, plain(t.verdict)));
}

// Removes cards, with a way back.
export async function removeCards(app, ids) {
  await app.call('todo', { act: 'drop', ids });
  app.note(ids.length === 1 ? 'The card is gone.' : `${ids.length} cards are gone.`, false, ['Undo', () => app.quiet('todo', { act: 'undrop', ids })]);
}

// On an open card that has not started: when it is due, and whether it goes first.
export function whenFields(app, t) {
  const iso = t.due ? new Date(t.due * 864e5).toISOString().slice(0, 10) : '';
  return el('div', { class: 'kbwhen' },
    el('label', {}, el('span', {}, 'Ready by'), el('input', { type: 'date', value: iso, data: { f: 'due' }, on: { change: (e) => { const at = e.target.valueAsNumber; app.quiet('todo', { act: 'due', ids: [t.id], text: Number.isFinite(at) && at > 0 ? String(Math.round(at / 864e5)) : '' }); } } })),
    el('label', { class: 'kbtick' }, el('input', { type: 'checkbox', checked: t.urgent, data: { f: 'urgent' }, on: { change: (e) => app.quiet('todo', { act: 'urgent', ids: [t.id], text: e.target.checked ? 'yes' : '' }) } }), el('span', {}, 'Urgent, goes first')));
}
