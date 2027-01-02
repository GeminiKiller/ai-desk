// Which AI answers for the team, and how to get one onto this computer. The office never asks for a
// password or a key: signing in happens in the AI company's own window.
import { namesDialog } from './names.js';
import { closeDialog, startSwitch, versionLine } from './open.js';
import { companyLine } from './companies.js';
import { complain, copyText, el, icon } from './kit.js';
import { resetDialog } from './board.js';
import { canHear, voiceDialog } from './voice.js';
import { LAYOUTS, layoutOf, PLACE, POST } from './world.js';
import { row } from './setup.js';
import { resumeTick } from './run.js';
import { askTick } from './change.js';

export const brainName = (b) => ({ claude: 'Claude', chatgpt: 'ChatGPT', command: 'your own program', practice: 'practice mode' }[b] ?? b);

const LINES = {
  claude: {
    mac: 'curl -fsSL https://claude.ai/install.sh | bash && ~/.local/bin/claude auth login',
    linux: 'curl -fsSL https://claude.ai/install.sh | bash && ~/.local/bin/claude auth login',
    windows: 'irm https://claude.ai/install.ps1 | iex; & "$env:USERPROFILE\\.local\\bin\\claude.exe" auth login',
  },
  claudeSignIn: { mac: 'claude auth login', linux: 'claude auth login', windows: 'claude auth login' },
  chatgpt: {
    mac: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
    linux: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
    windows: 'irm https://chatgpt.com/codex/install.ps1 | iex',
  },
};
const WINDOW = {
  mac: ['Open Terminal. Press Command and Space together, type Terminal, then press Return.', 'Return'],
  linux: ['Open a terminal window.', 'Enter'],
  windows: ['Open PowerShell. Press the Windows key, type PowerShell, then press Enter.', 'Enter'],
};

// How to get the office itself, for people who are looking at the preview.
export const INSTALL = {
  mac: 'curl -fsSL https://raw.githubusercontent.com/GeminiKiller/ai-desk/main/install.sh | sh',
  linux: 'curl -fsSL https://raw.githubusercontent.com/GeminiKiller/ai-desk/main/install.sh | sh',
  windows: 'irm https://raw.githubusercontent.com/GeminiKiller/ai-desk/main/install.ps1 | iex',
};

export const lineSteps = (app, line, last) => {
  const [open, key] = WINDOW[app.state.system];
  const copy = el('button', { type: 'button', on: { click: () => copyText(line, copy) } }, 'Copy');
  return el('ol', { class: 'steps' },
    el('li', {}, open),
    el('li', {}, `Copy this line, paste it there and press ${key}.`, el('div', { class: 'line' }, el('code', { tabIndex: 0 }, line), copy)),
    el('li', {}, last));
};

// The four choices, kept up to date while the window is open.
export function brains(app, want) {
  const root = el('div', { class: 'brains' });
  let checking = false;
  const paint = () => {
    const s = app.state, t = s.tools, sys = s.system, using = chosen(app, want);
    const pick = (id) => { want.brain = id; paint(); want.changed?.(); };
    const card = (id, title, state, good, body) => {
      const on = using === id;
      return el('div', { class: `brain${on ? ' on' : ''}` },
        el('label', {}, el('input', { type: 'radio', name: 'brain', checked: on, on: { change: () => pick(id) } }),
          el('span', {}, el('b', {}, title), el('i', { class: good ? 'good' : '' }, good && icon('check'), state))),
        on && body && el('div', { class: 'body' }, body));
    };
    const again = el('button', { type: 'button', disabled: checking, on: { click: () => {
      checking = true; paint();
      app.quiet('check');
      setTimeout(() => { checking = false; if (root.isConnected) paint(); }, 6000);
    } } }, checking ? 'Checking' : 'Check again');

    const claude = !t.claude ? ['Not on this computer yet', [
      el('p', {}, 'You need a paid Claude plan or a Claude Console account. The free plan does not include Claude Code, the program that does the work here.'),
      lineSteps(app, LINES.claude[sys], 'Sign in on the page that opens. Then come back here.'), again]]
      : !t.claude_ready ? ['Installed, not signed in', [lineSteps(app, LINES.claudeSignIn[sys], 'Sign in on the page that opens. Then come back here.'), again]]
      : [`Ready. ${t.claude_note}`, null];
    const gpt = !t.chatgpt ? ['Not on this computer yet', [
      el('p', {}, 'This uses Codex, a program made by OpenAI, with your ChatGPT account.'),
      lineSteps(app, LINES.chatgpt[sys], 'When it has finished, come back here and press "Check again".'), again]]
      : !t.chatgpt_ready ? [s.signing_in ? 'Waiting for you to sign in' : 'Installed, not signed in', [
        el('p', {}, "A page from OpenAI opens in your browser. The office never sees your password."),
        el('button', { type: 'button', class: 'main', disabled: s.signing_in, on: { click: () => app.quiet('signin') } }, s.signing_in ? 'Finish signing in on the other page' : 'Sign in to ChatGPT'), again]]
      : [`Ready. ${t.chatgpt_note}`, null];

    // The preview is only a page, without the program that starts Claude Code or Codex. So it says
    // so where people look for them, and how to get the office that can.
    if (s.preview) {
      const real = (who) => [el('p', {}, `This page is only a preview, so it cannot use your ${who} plan. The office on your own computer can. The office is free, and you sign in on ${who === 'ChatGPT' ? "OpenAI's" : "Anthropic's"} own page.`),
        lineSteps(app, INSTALL[sys], 'The office opens in your browser. Choose your AI there, under Settings.')];
      const look = (id, title, state, body) => el('div', { class: `brain${want.looked === id ? ' on' : ''}` },
        el('label', {}, el('input', { type: 'radio', name: 'brain', checked: want.looked === id, on: { change: () => { want.looked = id; paint(); want.changed?.(); } } }), el('span', {}, el('b', {}, title), el('i', {}, state))),
        want.looked === id && el('div', { class: 'body' }, body));
      const own = (id, ...rest) => { const c = card(id, ...rest); if (want.looked) { c.classList.remove('on'); c.querySelector('input').checked = false; } c.querySelector('input').addEventListener('change', () => { want.looked = ''; paint(); }); return c; };
      root.replaceChildren(
        t.claude_ready ? own('claude', 'Claude', `Ready. ${t.claude_note}`, true, null) : look('get-claude', 'Claude', 'Needs the office on your own computer', real('Claude')),
        look('get-chatgpt', 'ChatGPT', 'Needs the office on your own computer', real('ChatGPT')),
        own('practice', 'Practice mode', 'No AI and no real work. Everyone follows a script, so you can look around.', false, null));
      return;
    }
    root.replaceChildren(
      card('claude', 'Claude', claude[0], t.claude_ready, claude[1]),
      card('chatgpt', 'ChatGPT', gpt[0], t.chatgpt_ready, gpt[1]),
      card('command', 'Another program on this computer', 'For an AI that runs offline, such as Ollama', false, [
        el('p', {}, 'The office sends the question to this command and shows whatever it prints. Only use a command you trust.'),
        el('input', { type: 'text', value: want.command, placeholder: 'ollama run llama3.2', spellcheck: false, 'aria-label': 'Command', on: { input: (e) => { want.command = e.target.value; want.changed?.(); } } })]),
      card('practice', 'Practice mode', 'No AI and no real work. Everyone follows a script, so you can look around.', false, null));
  };
  const heard = () => {
    if (!root.isConnected) { document.removeEventListener('office', heard); return; }
    checking = false;
    if (root.contains(document.activeElement) && document.activeElement.type === 'text') return;
    paint();
  };
  document.addEventListener('office', heard);
  // A sign-in in another window is noticed when you come back to this one.
  const back = () => { if (!root.isConnected) removeEventListener('focus', back); else app.quiet('check'); };
  addEventListener('focus', back);
  paint();
  return root;
}

// The AI that is chosen, or nothing while nobody has chosen one that can think.
export const chosen = (app, want) => (want.brain !== 'auto' ? want.brain : app.state.using === 'practice' && want.first ? '' : app.state.using);

// Lets the office really ask the AI something. `heard` is called each time more is known, and at the
// end with `done`. Returns a function that ends the test early.
export function tryOut(app, brain, command, heard) {
  const id = Date.now();
  let over = false;
  const tell = (t) => {
    if (over) return;
    if (t.done) end();
    heard(t);
  };
  const news = () => { if (app.state.trial?.id === id) tell(app.state.trial); };
  const late = setTimeout(() => tell({ done: true, saved: true, asked: true, trouble: 'The office did not finish this check. Look whether its window is still open, and try again.' }), 200000);
  const end = () => { over = true; clearTimeout(late); document.removeEventListener('trial', news); };
  document.addEventListener('trial', news);
  app.call('try', { id, brain, command: command.trim() }).catch((e) => tell({ done: true, saved: true, asked: true, trouble: e.message }));
  return () => { if (!over) { end(); app.quiet('try', { brain: '' }); } };
}

// The ways the desks can stand, each with a small floor plan. Without the 3D view there is nothing
// to choose.
// How each kind of place looks from above, by its number in the 3D office, and what else is in a room.
const SHAPES = {
  [POST.chair]: '<rect x="-.76" y="-.42" width="1.52" height=".84" rx=".12"/><circle cy="-.8" r=".34"/>',
  [POST.stand]: '<rect x="-.6" y="-.34" width="1.2" height=".68" rx=".08"/><circle cy="-.74" r=".32"/>',
  [POST.sofa]: '<rect x="-.47" y="-1.3" width=".94" height=".3" rx=".1"/><rect x="-.47" y="-.94" width=".94" height=".72" rx=".14"/>',
  [POST.bean]: '<circle cy="-.76" r=".56"/>',
  [POST.mark]: '<rect x="-.26" y="-.2" width=".52" height=".4" rx=".06"/><circle cy="-.74" r=".34"/>',
  [POST.camera]: '<path d="M-.3-.3h.6v.6h-.6zM-.16.36h.32l.16.36h-.64z"/><circle cy="-.8" r=".34"/>',
};
const ROOMS = {
  trading: '<path d="M-6.9-2.5l3.45-1.1h2.5l3.45 1.1" fill="none" stroke="currentColor" stroke-width=".34" stroke-linejoin="round"/>',
  studio: '<path d="M-8.3-1.9A2.3 2.3 0 0 1-5.9-4.5" fill="none" stroke="currentColor" stroke-width=".34" stroke-linecap="round"/>',
};

function seating(app, want) {
  if (!app.plan(0)) return null;
  const draw = (i) => {
    const p = app.plan(i), room = LAYOUTS[i].id, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '-8.8 -4.9 13.8 8.6');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ROOMS[room] ?? '';
    for (let d = 0; d < p.length; d += PLACE) {
      const g = document.createElementNS(svg.namespaceURI, 'g');
      g.setAttribute('transform', `translate(${p[d]} ${p[d + 1]}) rotate(${-p[d + 2] * 180 / Math.PI})`);
      g.innerHTML = SHAPES[p[d + 3]];
      svg.append(g);
    }
    return svg;
  };
  const about = el('small', {}, LAYOUTS[layoutOf(want.desks)].about);
  return el('fieldset', { class: 'plans' }, el('legend', {}, 'What does the office look like?'),
    LAYOUTS.map((l, i) => el('label', {}, el('input', { type: 'radio', name: 'desks', value: l.id, checked: i === layoutOf(want.desks), on: { change: () => { want.desks = l.id; about.textContent = l.about; } } }), draw(i), el('span', {}, l.name))), about);
}

// Messages from the computer itself, for when the office is behind another window.
// Where the office of the preview is kept. The real office keeps everything on the computer.
const KEPT = {
  looking: ['wait', 'One moment', 'Looking whether your Claude account can keep this office.'],
  account: ['good', 'In your Claude account, and in this browser', 'Open this page on another computer or phone with the same account, and your team, chats, notebooks and files are there. Photos and documents that you hand over are not kept.'],
  off: ['warn', 'Only in this browser', 'Another device does not have it, and it is gone when you clear this browser.'],
  browser: ['warn', 'Only in this browser', 'Your Claude account cannot keep it here, for example because you are not signed in, or may only look at this page.'],
  trouble: ['warn', 'In this browser for now', 'Your Claude account does not answer at the moment. What is new goes there as soon as it does.'],
  full: ['warn', 'Not everything fits in your Claude account', 'What is missing there is still in this browser. Take out old files and talks to make room.'],
};
function keeping(app) {
  if (!app.state.account) return null;
  const at = el('div', { class: 'keeping', 'aria-live': 'polite' });
  const paint = () => {
    if (at.isConnected || !at.childNodes.length) {
      const where = app.state.account, [state, title, text] = KEPT[where], can = where !== 'looking' && where !== 'browser';
      const box = el('input', { type: 'checkbox', checked: where !== 'off', on: { change: async () => {
        box.disabled = true;
        try { await app.call('account', { on: box.checked }); app.note(box.checked ? 'This office is in your Claude account again.' : 'Taken out of your Claude account. It is still in this browser.'); }
        catch (e) { app.note(e.message, true); }
        paint();
      } } });
      at.replaceChildren(
        el('ul', { class: 'checks' }, row(state, title, text)),
        can && el('label', { class: 'tick' }, box, el('span', {}, el('b', {}, 'Keep this office in my Claude account'), 'Nobody else who opens this page can read it. A warning: that is a rule of this page, and whoever can edit the page could change it. Without the tick it is taken out of the account, and every device keeps only its own copy.')));
    } else document.removeEventListener('account', paint);
  };
  document.addEventListener('account', paint);
  paint();
  return [el('h3', {}, 'Where this office is kept'), at];
}

function knocking(app) {
  if (app.state.preview || !('Notification' in window)) return null;
  const box = el('input', { type: 'checkbox', checked: localStorage.getItem('knock') === 'yes' && Notification.permission === 'granted', on: { change: async () => {
    const ok = box.checked && await Notification.requestPermission() === 'granted';
    if (box.checked && !ok) app.note('Your browser does not let this page send messages. Allow them next to the address, and try again.', true);
    box.checked = ok;
    localStorage.setItem('knock', ok ? 'yes' : 'no');
  } } });
  return el('label', { class: 'tick' }, box, el('span', {}, el('b', {}, 'Tell me when someone needs me'), 'A message from your computer when somebody has an answer or a question and you are looking at something else.'));
}

export function settingsDialog(app) {
  const s = app.state.settings, want = { brain: s.brain, command: s.command, desks: s.desks };
  const name = el('input', { type: 'text', value: s.boss, maxLength: 40 });
  const folder = el('input', { type: 'text', value: s.folder, placeholder: app.state.folder, spellcheck: false });
  const limit = el('input', { type: 'number', min: 0, max: 100000, step: 1, inputMode: 'numeric', value: s.limit || '', placeholder: 'No limit' });
  const used = app.state.spent.filter((t) => t > Date.now() - 864e5).length;
  const news = el('input', { type: 'checkbox', checked: s.news }), ask = el('input', { type: 'checkbox', checked: s.ask !== false });
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const save = el('button', { type: 'submit', class: 'main' }, 'Save');
  // A new choice of AI has to answer first. One that is only out of answers for now can be saved anyway.
  let sure = false, stop = null, said = '';
  want.changed = () => { sure = false; save.textContent = 'Save'; complain(wrong, ''); };
  const works = async () => {
    const same = want.brain === s.brain && (want.brain !== 'command' || want.command.trim() === s.command);
    if (sure || same || want.brain === 'practice') return true;
    if (want.brain === 'command' && !want.command.trim()) { complain(wrong, 'Type the command first, or choose another AI.'); return false; }
    save.disabled = true;
    save.textContent = 'Asking a test question';
    const t = await new Promise((done) => { stop = tryOut(app, want.brain, want.command, (t) => { if (t.done) done(t); }); });
    save.disabled = false;
    said = t.said ?? '';
    sure = !!t.trouble && !!t.asked;
    save.textContent = sure ? 'Save anyway' : 'Save';
    if (t.trouble) complain(wrong, `${t.trouble}${t.asked ? '' : ' Follow the steps above, or choose another AI.'}`);
    return !t.trouble;
  };
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    complain(wrong, '');
    if (!await works()) return;
    try { await app.call('settings', { ...app.state.settings, brain: want.brain, command: want.command.trim(), boss: name.value.trim(), folder: folder.value.trim(), desks: want.desks, limit: Math.max(0, Math.floor(Number(limit.value) || 0)), news: news.checked, ask: ask.checked, welcomed: true }); }
    catch (err) { complain(wrong, err.message); return; }
    shut();
    app.note(said ? `Saved. The AI answered the test question: "${said}"` : 'Saved.');
  } } },
    el('h2', {}, 'Settings'),
    el('h3', {}, 'Which AI does the team think with?'),
    brains(app, want),
    companyLine(app),
    seating(app, want),
    el('label', { class: 'field' }, el('span', {}, 'What the team calls you'), name),
    el('button', { type: 'button', class: 'link', on: { click: () => namesDialog(app) } }, 'Change the names of the office, the co-workers and the pets'),
    !app.state.preview && el('label', { class: 'field' }, el('span', {}, 'Shared folder'), folder, el('small', {}, 'The only folder your co-workers work in, unless you let one of them run programs. Leave it empty to use the one that came with the office.')),
    el('label', { class: 'field' }, el('span', {}, 'Most answers in 24 hours'), limit, el('small', {}, `Keeps the team from using up your AI plan. ${used} so far in the last 24 hours. Practice mode does not count.`)),
    askTick(app, ask),
    resumeTick(app),
    keeping(app),
    knocking(app),
    startSwitch(app),
    app.state.version && el('label', { class: 'tick' }, news, el('span', {}, el('b', {}, 'Tell me when there is a new version'), 'Once a day, AI Desk asks GitHub, where its versions are. GitHub then sees your internet address, and nothing else about you.')),
    el('div', { class: 'row' },
      !app.state.preview && el('button', { type: 'button', on: { click: () => closeDialog(app) } }, 'Close the office'),
      el('button', { type: 'button', class: 'risky', on: { click: () => resetDialog(app) } }, 'Reset the office'),
      canHear && el('button', { type: 'button', on: { click: () => voiceDialog(app) } }, icon('mic'), 'Voice settings')),
    versionLine(app),
    el('div', { class: 'row end stick' }, wrong, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), save)),
  { closed: () => stop?.() });
}
