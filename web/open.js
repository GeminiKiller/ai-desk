// The office as a program: opening by itself when you sign in to the computer, closing, and a word
// when there is a newer version.
import { el } from './kit.js';
import { INSTALL, lineSteps } from './connect.js';

const REPO = 'https://github.com/GeminiKiller/ai-desk';
// How to open it again by hand.
const AGAIN = {
  mac: 'To open it again, double-click "Start AI Desk" in the AI Desk folder.',
  windows: 'To open it again, choose AI Desk in the Start menu.',
  linux: 'To open it again, choose AI Desk in your list of programs.',
};

// Switches it on or off at once, because this is the computer's own list and not ours.
async function starts(app, how) {
  await app.call('start', { how });
  app.state.starts = how;
  app.note(how === 'no' ? 'AI Desk does not open by itself any more.' : 'Done. AI Desk opens by itself the next time you sign in to this computer.');
}

// For Settings. Nothing where the computer has no such list.
export function startSwitch(app) {
  if (!app.state.starts) return null;
  const on = () => app.state.starts !== 'no';
  const show = el('input', { type: 'checkbox', checked: app.state.starts !== 'quiet' }), box = el('input', { type: 'checkbox', checked: on() });
  const second = el('label', { class: 'tick under', hidden: !on() }, show, el('span', {}, el('b', {}, 'Show this page too'), 'Without it, the office opens quietly, and the team can work on what is on the calendar.'));
  const put = async () => {
    box.disabled = show.disabled = true;
    try { await starts(app, !box.checked ? 'no' : show.checked ? 'page' : 'quiet'); } catch (e) { app.note(e.message, true); }
    box.disabled = show.disabled = false;
    box.checked = on();
    if (on()) show.checked = app.state.starts === 'page';
    second.hidden = !on();
  };
  box.addEventListener('change', put);
  show.addEventListener('change', put);
  return el('div', { class: 'ticks' }, el('label', { class: 'tick' }, box, el('span', {}, el('b', {}, 'Open AI Desk when I sign in to this computer'), 'Then it is open when a job on the calendar is due, as long as the computer is on and awake.')), second);
}

// For the calendar, next to the sentence that the office has to be open.
export function startLink(app, done) {
  if (app.state.starts !== 'no') return null;
  return el('button', { type: 'button', class: 'link', on: { click: async (e) => {
    e.target.disabled = true;
    try { await starts(app, 'page'); done(); } catch (err) { e.target.disabled = false; app.note(err.message, true); }
  } } }, 'Open it by itself when I sign in');
}

export function closeDialog(app) {
  const busy = app.state.team.filter((p) => [1, 2, 3].includes(app.status(p.id).doing)).map((p) => p.name);
  const some = app.state.meeting ? 'The meeting stops now.' : busy.length ? `${busy.join(' and ')} ${busy.length === 1 ? 'is' : 'are'} working and will stop.` : 'Nobody is working right now.';
  const jobs = app.state.calendar.jobs.some((r) => r.on) ? ' Jobs on the calendar wait until you open it again.' : '';
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    // The answer may not arrive, because the office is closing.
    try { await app.call('close', {}); } catch { /* the page says that it is closed */ }
    shut();
  } } },
    el('h2', {}, 'Close the office?'),
    el('p', {}, `${some}${jobs} Everything is saved.`),
    el('p', {}, `${AGAIN[app.state.system]}${app.state.starts && app.state.starts !== 'no' ? ' It also opens when you sign in to this computer.' : ''}`),
    el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Leave it open'), el('button', { type: 'submit', class: 'main' }, 'Close the office'))));
}

// A new version --------------------------------------------------------------------------------

// An office in a place of its own has to say where it is.
function line(s) {
  const plain = INSTALL[s.system];
  if (!s.place) return plain;
  return s.system === 'windows' ? `$env:AI_DESK_HOME = '${s.place.replaceAll("'", "''")}'; ${plain}` : plain.replace(/ sh$/, ` AI_DESK_HOME='${s.place.replaceAll("'", "'\\''")}' sh`);
}
const isNew = (s) => s.newest && s.settings.news;
const whatsNew = (v) => el('a', { href: `${REPO}/releases/tag/v${v}`, target: '_blank', rel: 'noreferrer' }, 'See what is new');

export function newsDialog(app) {
  const s = app.state;
  app.dialog((shut) => el('div', { class: 'sheet' },
    el('h2', {}, `Get version ${s.newest}`),
    el('p', { class: 'lead' }, `You have version ${s.version}. Your team, chats, handbook and files stay as they are. `, whatsNew(s.newest)),
    lineSteps(app, line(s), 'This office closes, and the new one opens in your browser.'),
    el('p', {}, 'Anybody who is working then stops. So wait until they are done.'),
    el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Close'))));
}

const corner = el('section', { id: 'newer', 'aria-label': 'A new version', hidden: true });
document.body.append(corner);
export function newsCard(app) {
  const s = app.state, put = JSON.parse(localStorage.getItem('later') ?? '{}');
  corner.hidden = !isNew(s) || !s.settings.welcomed || (put.version === s.newest && Date.now() < put.until);
  if (corner.hidden) return;
  corner.replaceChildren(
    el('div', { class: 'top' }, el('b', {}, `Version ${s.newest} is out`), el('button', { type: 'button', class: 'link', on: { click: () => { localStorage.setItem('later', JSON.stringify({ version: s.newest, until: Date.now() + 7 * 864e5 })); newsCard(app); } } }, 'Not now')),
    el('p', {}, `You have ${s.version}. Getting it takes one line.`),
    el('div', { class: 'acts' }, el('button', { type: 'button', class: 'go', on: { click: () => newsDialog(app) } }, 'How to get it'), whatsNew(s.newest)));
}

// For the end of Settings. Only a version that was released has a number.
export function versionLine(app) {
  const s = app.state;
  if (!s.version) return null;
  return el('p', { class: 'version' }, `AI Desk ${s.version}. `, isNew(s) ? el('button', { type: 'button', class: 'link', on: { click: () => newsDialog(app) } }, `Version ${s.newest} is out`) : whatsNew(s.version));
}
