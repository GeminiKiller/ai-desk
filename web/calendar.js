// The calendar on the wall: jobs that come back, or that wait for one day. The office starts them by
// itself while it is open. What was due while it was closed waits for you to say if it is still
// wanted.
import { startLink } from './open.js';
import { el, icon } from './kit.js';
import { dayOf, noon, weekday, fallsOn, nextDue, momentOf, perWeek, words, longDay, clock, dayName, shifts } from './dates.js';

const upper = (t) => t.replace(/^./, (c) => c.toUpperCase());
const short = (t, n = 90) => { const one = t.replace(/\s+/g, ' ').trim(); return one.length > n ? `${one.slice(0, n).replace(/\s\S*$/, '')} ...` : one; };
const whose = (app, r) => (r.who === 'all' ? 'Everyone' : app.known(r.who)?.name ?? r.who);
// Does not start any more without you, or did not the last time.
const stuck = (r) => r.missed > 0 || !!r.note;
const late = (at) => { const d = dayOf(Date.now()) - dayOf(at), t = new Date(at), when = clock(t.getHours() * 60 + t.getMinutes()); return d === 0 ? `today at ${when}` : d === 1 ? `yesterday at ${when}` : `on ${longDay(dayOf(at))} at ${when}`; };
const soon = (at) => { const d = dayOf(at) - dayOf(Date.now()); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : longDay(dayOf(at)); };

// How many answers from the AI plan it takes each time, at least.
const answers = (app, who) => (who === 'all' ? app.state.team.map((p) => p.id) : [who]).filter((id) => ['claude', 'chatgpt'].includes(app.state.brains[id])).length;

function portrait(app, r, size) {
  const p = app.known(r.who);
  return p ? app.face(p, size) : el('span', { class: 'mark' }, icon('people'));
}

// What has to be on for the calendar to work.
const open = (app) => (app.state.preview ? 'This page has to be open at that time' : 'AI Desk has to be open at that time, with this computer on');
const change = (app, act, r) => app.call('calendar', { act, job: { id: r.id, who: r.who, text: r.text } });

// Tells the office how this computer's clock runs, if it does not know yet or you have travelled.
export function tellTime(app) {
  const zone = shifts();
  if (JSON.stringify(zone) !== JSON.stringify(app.state.calendar.zone)) app.quiet('zone', { zone });
}

// Buttons for a job that was missed or that could not start.
function choices(app, r, { look } = {}) {
  const b = (text, act, kind = '') => el('button', { type: 'button', class: kind, on: { click: async (e) => {
    e.target.disabled = true;
    try { await change(app, act, r); } catch { e.target.disabled = false; return; }
    if (act === 'now') app.note(r.who === 'all' ? 'They walk to the meeting room.' : `${whose(app, r)} has started.`);
  } } }, text);
  return [look ?? b('Do it now', 'now', 'go'), b(r.missed ? 'Skip it' : 'All right', 'skip', 'link')];
}
const gone = (app, r) => r.who !== 'all' && !app.person(r.who);
const why = (app, r) => (gone(app, r) ? `${whose(app, r)} does not work here any more. Choose somebody else.` : r.missed ? `It was due ${late(r.missed)}, while the office was closed.` : r.note);

// The card in the corner, for what did not start by itself.
const corner = el('section', { id: 'due', 'aria-label': 'From the calendar', hidden: true });
document.body.append(corner);
let later = '';
export function dueCard(app) {
  const all = app.state.calendar.jobs.filter(stuck), key = all.map((r) => `${r.id} ${r.missed} ${r.note}`).join();
  corner.hidden = !all.length || key === later || !app.state.settings.welcomed;
  if (corner.hidden) return;
  corner.replaceChildren(
    el('div', { class: 'top' }, el('b', {}, 'From the calendar'), el('button', { type: 'button', class: 'link', on: { click: () => { later = key; dueCard(app); } } }, 'Later')),
    ...all.slice(0, 2).map((r) => el('div', { class: 'late' }, portrait(app, r, 72),
      el('div', {}, el('b', {}, upper(short(r.text, 70))), el('p', {}, why(app, r)),
        el('div', { class: 'acts' }, choices(app, r, r.missed ? {} : { look: el('button', { type: 'button', class: 'go', on: { click: () => calendarDialog(app) } }, 'Look') }))))),
    all.length > 2 && el('button', { type: 'button', class: 'link', on: { click: () => calendarDialog(app) } }, `${all.length - 2} more on the calendar`) || '');
}

export function calendarDialog(app) {
  const list = el('div', { class: 'groups' }), page = el('div', { class: 'month' }), foot = el('div', { class: 'hours' });
  let at = noon(dayOf(Date.now()));
  at = new Date(at.getFullYear(), at.getMonth(), 1, 12);
  const back = () => calendarDialog(app);

  // The month, as it hangs on the wall. A click on a day plans something for it.
  function month() {
    const today = dayOf(Date.now()), first = dayOf(at), count = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate(), jobs = app.state.calendar.jobs.filter((r) => r.on);
    const turn = (n, name, arrow) => el('button', { type: 'button', 'aria-label': name, on: { click: () => { at = new Date(at.getFullYear(), at.getMonth() + n, 1, 12); month(); page.querySelector(`[aria-label="${name}"]`).focus(); } } }, arrow);
    const box = (day) => {
      const due = jobs.filter((r) => fallsOn(r, day)), said = due.map((r) => `${clock(r.at)} ${whose(app, r)}: ${short(r.text, 60)}`).join('\n');
      return el('button', { type: 'button', class: `${day === today ? 'today' : ''}${due.length && day >= today ? ' has' : ''}`, disabled: day < today, title: said || null, 'aria-label': `${longDay(day)}${said ? `. ${said}` : ''}. Plan a job`, on: { click: () => repeatDialog(app, { every: 'once', days: [day] }, back) } },
        el('span', {}, noon(day).getDate()), day >= today && due.length > 0 && el('i', {}, due.slice(0, due.length > 3 ? 2 : 3).map((r) => portrait(app, r, 40)), due.length > 3 && el('em', {}, `+${due.length - 2}`)));
    };
    page.replaceChildren(
      el('div', { class: 'top' }, turn(-1, 'The month before', icon('back')), el('b', {}, at.toLocaleDateString('en', { month: 'long', year: 'numeric' })), turn(1, 'The next month', icon('next'))),
      el('div', { class: 'daygrid' }, [1, 2, 3, 4, 5, 6, 7].map((n) => el('small', { 'aria-hidden': 'true' }, dayName(n, 'short'))),
        Array.from({ length: weekday(first) - 1 }, () => el('span')), Array.from({ length: count }, (_, n) => box(first + n))));
  }

  function row(r) {
    const t = r.on ? nextDue(r) : 0, b = (text, fn, kind = '') => el('button', { type: 'button', class: kind, on: { click: fn } }, text);
    const late = stuck(r) || gone(app, r), act = (what) => (e) => { e.target.disabled = true; change(app, what, r).catch(() => { e.target.disabled = false; }); };
    return el('li', { data: { state: r.on ? 'todo' : 'done' } }, portrait(app, r, 88),
      el('div', {}, el('b', {}, words(r), !r.on && !r.missed && el('em', {}, 'paused')), el('p', {}, `${whose(app, r)}: ${short(r.text, 160)}`),
        late && el('p', { class: 'asks' }, why(app, r)), t > 0 && el('i', {}, `Next: ${soon(t)}`)),
      el('div', { class: 'acts' }, gone(app, r) ? [b('Change', () => repeatDialog(app, r, back), 'go')] : r.missed ? choices(app, r) : [b('Change', () => repeatDialog(app, r, back)), b('Do it now', async (e) => { e.target.disabled = true; try { await change(app, 'now', r); app.note(r.who === 'all' ? 'They walk to the meeting room.' : `${whose(app, r)} has started.`); } catch { e.target.disabled = false; } }), b(r.on ? 'Pause' : 'Go on', act(r.on ? 'off' : 'on'), r.on ? 'link' : 'go')]));
  }

  function paint() {
    const jobs = app.state.calendar.jobs, order = (r) => (r.on && nextDue(r)) || Infinity;
    const missed = jobs.filter((r) => r.missed), rest = jobs.filter((r) => !r.missed).sort((a, b) => order(a) - order(b));
    month();
    const part = (name, some) => some.length && el('section', { class: 'group' }, el('div', { class: 'top' }, el('h3', {}, name, el('span', {}, some.length))), el('ul', { class: 'jobs' }, some.map(row)));
    list.replaceChildren(...[part('Still wanted?', missed), part('Planned', rest)].filter(Boolean));
    if (!jobs.length) list.replaceChildren(el('p', { class: 'lead' }, 'Nothing is planned yet. Let someone write the news every morning, or close the books at the end of each month.'));
    const n = jobs.filter((r) => r.on).reduce((sum, r) => sum + perWeek(r) * answers(app, r.who), 0);
    foot.replaceChildren(el('small', {}, `${open(app)}. What was due while it was closed does not start by itself. It waits for you here.${n ? ` In the next seven days this takes at least ${n} ${n === 1 ? 'answer' : 'answers'} from your AI plan.` : ''} `, startLink(app, month) ?? ''));
  }

  const heard = () => { if (list.isConnected) paint(); else for (const n of ['calendar', 'office']) document.removeEventListener(n, heard); };
  app.dialog(() => {
    paint();
    return el('div', { class: 'sheet calendar' }, el('h2', {}, 'Calendar'), page, el('div', { class: 'planned' }, el('button', { type: 'button', class: 'main', on: { click: () => repeatDialog(app, {}, back) } }, icon('plus'), 'Plan a job'), list, foot));
  }, { wide: true });
  for (const n of ['calendar', 'office']) document.addEventListener(n, heard);
}

// Plans a job, or changes one. `start` holds what is known already, and `back` says where to go
// afterwards.
export function repeatDialog(app, start = {}, back = null) {
  if (!app.state.team.length) { app.note('Nobody works here yet. Add a co-worker first.'); app.hire(); return; }
  const today = dayOf(Date.now()), day = start.every === 'once' && start.days?.length ? start.days[0] : today + 1;
  const r = { id: start.id ?? 0, who: start.who && (start.who === 'all' || app.person(start.who)) ? start.who : start.id ? '' : app.state.team[0].id, every: start.every ?? 'week', at: start.at ?? 540 };
  // What was chosen for each way is kept while you look at the others.
  const days = { week: [weekday(day)], month: [noon(day).getDate()], once: [day], [r.every]: [...(start.days?.length ? start.days : r.every === 'week' ? [weekday(day)] : [day])] };
  if (!start.every) days.week = [1];

  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true }), say = (t) => { wrong.textContent = t; wrong.hidden = !t; };
  const box = el('textarea', { rows: 3, maxLength: 8000, value: start.text ?? '', autofocus: !start.text, placeholder: 'Write a short overview of the news in my trade, with links.', on: { input: () => say('') } });
  const seats = el('div', { class: 'seats' }), told = el('small', { role: 'status' }), which = el('div', { class: 'whichdays' }), sum = el('p', { class: 'sum', role: 'status' });
  const time = el('input', { type: 'time', required: true, value: `${String(Math.floor(r.at / 60)).padStart(2, '0')}:${String(r.at % 60).padStart(2, '0')}`, on: { input: () => { const [h, m] = time.value.split(':').map(Number); if (time.value) { r.at = h * 60 + m; tell(); } } } });
  const toggle = (on, text, fn, name) => el('button', { type: 'button', 'aria-pressed': String(on), 'aria-label': name ?? null, on: { click: fn } }, text);
  const how = el('div', { class: 'often' });

  function tell() {
    const now = { ...r, days: [...days[r.every]].sort((a, b) => a - b) }, t = now.days.length ? nextDue(now) : 0, n = answers(app, r.who) * perWeek(now);
    say('');
    sum.textContent = !now.days.length ? 'Choose at least one day.' : !t ? 'That moment is over already. Choose a later one.' : r.every === 'once' ? `${words(now)}.` : `${words(now)}. First time ${soon(t)}.`;
    if (t && n) sum.append(el('small', {}, `Takes at least ${n} ${n === 1 ? 'answer' : 'answers'} from your AI plan ${r.every === 'once' ? '' : 'each week'}`.trim() + '.'));
  }
  function pick() {
    const on = days[r.every], flip = (d) => () => { days[r.every] = on.includes(d) ? on.filter((x) => x !== d) : [...on, d]; const k = [...which.querySelectorAll('button')].indexOf(document.activeElement); pick(); which.querySelectorAll('button')[k]?.focus(); };
    how.replaceChildren(...[['week', 'Every week'], ['month', 'Every month'], ['once', 'Just once']].map(([id, name]) => toggle(r.every === id, name, () => { r.every = id; pick(); how.querySelector('[aria-pressed="true"]').focus(); })));
    which.className = `whichdays by-${r.every}`;
    if (r.every === 'week') which.replaceChildren(...[1, 2, 3, 4, 5, 6, 7].map((d) => toggle(on.includes(d), dayName(d, 'short'), flip(d), dayName(d))));
    else if (r.every === 'month') which.replaceChildren(...Array.from({ length: 30 }, (_, n) => toggle(on.includes(n + 1), String(n + 1), flip(n + 1), `Day ${n + 1}`)), toggle(on.includes(31), 'Last day', flip(31)));
    else {
      const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
      which.replaceChildren(el('input', { type: 'date', required: true, 'aria-label': 'Day', min: iso(today), value: iso(on[0]), on: { input: (e) => { const v = Date.parse(e.target.value); if (v) { days.once = [Math.round(v / 864e5)]; tell(); } } } }));
    }
    tell();
  }
  function people() {
    const one = (id, face, name, title) => el('button', { type: 'button', 'aria-pressed': String(r.who === id), title, data: { id }, on: { click: () => { r.who = id; people(); seats.querySelector(`[data-id="${id}"]`).focus(); } } }, face, el('span', {}, name));
    seats.replaceChildren(...app.state.team.map((p) => one(p.id, app.face(p, 80), p.name, p.role)), app.state.team.length > 1 && one('all', el('span', { class: 'mark' }, icon('people')), 'All', 'A quick round in the meeting room') || '');
    const p = app.person(r.who);
    told.textContent = p ? `${p.name}, ${p.role.toLowerCase()}.` : r.who === 'all' ? 'A quick round in the meeting room: everybody answers once.' : 'Choose who does it.';
    tell();
  }

  const save = el('button', { type: 'submit', class: 'main' }, start.id ? 'Save the changes' : 'Put it on the calendar');
  const form = el('form', { class: 'sheet repeat', noValidate: true, on: { submit: async (e) => {
    e.preventDefault();
    if (!box.value.trim()) { say('Write down what has to be done.'); box.focus(); return; }
    if (!r.who) { say('Choose who does it.'); seats.querySelector('button').focus(); return; }
    if (!time.value) { say('Choose a time.'); time.focus(); return; }
    const job = { ...r, text: box.value.trim(), days: [...days[r.every]].sort((a, b) => a - b) };
    if (r.every === 'once' && momentOf(job.days[0], job.at) <= Date.now()) { say('That moment is over already. Choose a later one.'); time.focus(); return; }
    save.disabled = true;
    try { await app.call('calendar', { act: 'put', job }); } catch (x) { say(x.message); save.disabled = false; return; }
    app.note(`On the calendar: ${words(job).replace(/^(Every|On)/, (w) => w.toLowerCase())}.`);
    if (back) back(); else form.closest('dialog')?.close();
  } } },
    el('h2', {}, start.id ? 'Change this job' : 'Plan a job'),
    el('label', { class: 'field' }, el('span', {}, 'What has to be done?'), box),
    el('fieldset', { class: 'for' }, el('legend', {}, 'Who does it?'), seats, told),
    el('fieldset', { class: 'for' }, el('legend', {}, 'When?'), how, el('div', { class: 'moment' }, which, el('label', { class: 'field' }, el('span', {}, 'At'), time))),
    sum, el('small', {}, `${open(app)}. If it was closed, it asks you the next time whether it is still wanted.`), wrong,
    el('div', { class: 'row end stick' },
      start.id > 0 && el('button', { type: 'button', class: 'risky', on: { click: async () => { try { await change(app, 'drop', start); } catch { return; } app.note('Taken off the calendar.'); if (back) back(); else form.closest('dialog')?.close(); } } }, 'Take it off'),
      back && el('button', { type: 'button', on: { click: back } }, 'Back'), save));
  app.dialog(() => form);
  pick();
  people();
}
