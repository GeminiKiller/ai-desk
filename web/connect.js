// Which AI answers for the team, and how to get one onto this computer. The office never asks for a
// password or a key: signing in happens in the AI company's own window.
import { el, icon, copyText } from './kit.js';
import { resetDialog } from './board.js';
import { canHear, voiceDialog } from './voice.js';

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

const steps = (app, line, last) => {
  const [open, key] = WINDOW[app.state.system];
  const copy = el('button', { type: 'button', on: { click: () => copyText(line, copy) } }, 'Copy');
  return el('ol', { class: 'steps' },
    el('li', {}, open),
    el('li', {}, `Copy this line, paste it there and press ${key}.`, el('div', { class: 'line' }, el('code', { tabIndex: 0 }, line), copy)),
    el('li', {}, last));
};

// The four choices, kept up to date while the window is open.
function brains(app, want) {
  const root = el('div', { class: 'brains' });
  let checking = false;
  const paint = () => {
    const s = app.state, t = s.tools, sys = s.system, using = want.brain === 'auto' ? s.using : want.brain;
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
      steps(app, LINES.claude[sys], 'Sign in on the page that opens. Then come back here.'), again]]
      : !t.claude_ready ? ['Installed, not signed in', [steps(app, LINES.claudeSignIn[sys], 'Sign in on the page that opens. Then come back here.'), again]]
      : [`Ready. ${t.claude_note}`, null];
    const gpt = !t.chatgpt ? ['Not on this computer yet', [
      el('p', {}, 'This uses Codex, a program made by OpenAI, with your ChatGPT account.'),
      steps(app, LINES.chatgpt[sys], 'When it has finished, come back here and press "Check again".'), again]]
      : !t.chatgpt_ready ? [s.signing_in ? 'Waiting for you to sign in' : 'Installed, not signed in', [
        el('p', {}, "A page from OpenAI opens in your browser. The office never sees your password."),
        el('button', { type: 'button', class: 'main', disabled: s.signing_in, on: { click: () => app.quiet('signin') } }, s.signing_in ? 'Finish signing in on the other page' : 'Sign in to ChatGPT'), again]]
      : [`Ready. ${t.chatgpt_note}`, null];

    // The preview runs inside a web page, where only some of this is possible.
    if (s.preview) {
      root.replaceChildren(
        ...(t.claude_ready ? [card('claude', 'Claude', `Ready. ${t.claude_note}`, true, null)] : []),
        card('practice', 'Practice mode', 'No AI. Everyone follows a script, so you can look around.', false, null),
        el('p', {}, `This is a preview. In the version you download, the team can use ${t.claude_ready ? 'ChatGPT too' : 'Claude or ChatGPT'}, and work with your files.`));
      return;
    }
    root.replaceChildren(
      card('claude', 'Claude', claude[0], t.claude_ready, claude[1]),
      card('chatgpt', 'ChatGPT', gpt[0], t.chatgpt_ready, gpt[1]),
      card('command', 'Another program on this computer', 'For an AI that runs offline, such as Ollama', false, [
        el('p', {}, 'The office sends the question to this command and shows whatever it prints. Only use a command you trust.'),
        el('input', { type: 'text', value: want.command, placeholder: 'ollama run llama3.2', spellcheck: false, 'aria-label': 'Command', on: { input: (e) => { want.command = e.target.value; } } })]),
      card('practice', 'Practice mode', 'No AI. Everyone follows a script, so you can look around.', false, null));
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

export function welcomeDialog(app) {
  const want = { brain: 'auto', command: app.state.settings.command };
  const name = el('input', { type: 'text', value: app.state.settings.boss, placeholder: 'Your name', maxLength: 40, autocomplete: 'given-name' });
  const save = () => app.quiet('settings', { ...app.state.settings, brain: want.brain, command: want.command, boss: name.value.trim(), welcomed: true });
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: (e) => { e.preventDefault(); shut(); } } },
    el('h2', {}, 'Welcome to your office'),
    el('p', { class: 'lead' }, 'These are your co-workers. Click one to talk, and add more when you need them. Two questions first.'),
    el('label', { class: 'field' }, el('span', {}, 'What should the team call you?'), name),
    el('h3', {}, 'Which AI should they think with?'),
    brains(app, want),
    el('div', { class: 'row end stick' }, el('button', { type: 'submit', class: 'main' }, 'Meet the team'))),
  { closed: save });
}

export function settingsDialog(app) {
  const s = app.state.settings, want = { brain: s.brain, command: s.command };
  const name = el('input', { type: 'text', value: s.boss, maxLength: 40 });
  const folder = el('input', { type: 'text', value: s.folder, placeholder: app.state.folder, spellcheck: false });
  const limit = el('input', { type: 'number', min: 0, max: 100000, step: 1, inputMode: 'numeric', value: s.limit || '', placeholder: 'No limit' });
  const used = app.state.spent.filter((t) => t > Date.now() - 864e5).length;
  const wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    try { await app.call('settings', { ...app.state.settings, brain: want.brain, command: want.command.trim(), boss: name.value.trim(), folder: folder.value.trim(), limit: Math.max(0, Math.floor(Number(limit.value) || 0)), welcomed: true }); }
    catch (err) { wrong.textContent = err.message; wrong.hidden = false; return; }
    shut();
    app.note('Saved.');
  } } },
    el('h2', {}, 'Settings'),
    el('h3', {}, 'Which AI does the team think with?'),
    brains(app, want),
    el('label', { class: 'field' }, el('span', {}, 'What the team calls you'), name),
    !app.state.preview && el('label', { class: 'field' }, el('span', {}, 'Shared folder'), folder, el('small', {}, 'The only folder your co-workers work in, unless you let one of them run programs. Leave it empty to use the one that came with the office.')),
    el('label', { class: 'field' }, el('span', {}, 'Most answers in 24 hours'), limit, el('small', {}, `Keeps the team from using up your AI plan. ${used} so far in the last 24 hours. Practice mode does not count.`)),
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'risky', on: { click: () => resetDialog(app) } }, 'Reset the office'),
      canHear && el('button', { type: 'button', on: { click: () => voiceDialog(app) } }, icon('mic'), 'Voice settings')),
    wrong,
    el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'submit', class: 'main' }, 'Save'))));
}
