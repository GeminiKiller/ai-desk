// The chat panel: one conversation at a time, with a co-worker or with everybody.
import { el, icon, prose, plain, copyReply } from './kit.js';
import { DOING } from './world.js';
import { hireDialog } from './hire.js';
import { brainName } from './connect.js';
import { fireDialog } from './board.js';

const REACH = {
  talk: 'can only talk, and sees none of your files',
  read: 'can read the shared folder, but not change it',
  write: 'can read and change files in the shared folder',
  full: 'can change files and run programs on this computer',
};

export class Chat {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.typed = new Map();
    this.aloud = localStorage.getItem('aloud') === 'yes';
  }

  get person() { return this.app.person(this.app.open); }

  show(id) {
    if (this.app.open === id) { this.box?.focus(); return; }
    this.app.open = id;
    this.root.hidden = false;
    this.#build();
    document.body.classList.add('talking');
    this.app.moved();
    this.box.focus({ preventScroll: true });
  }

  close() {
    const was = this.app.open;
    this.app.open = null;
    this.root.hidden = true;
    document.body.classList.remove('talking');
    speechSynthesis?.cancel();
    this.app.moved();
    document.querySelector(`#cards [data-id="${was}"] button`)?.focus({ preventScroll: true });
  }

  // After the team or the settings change.
  refresh() { if (this.app.open) { const at = document.activeElement === this.box; this.#build(); if (at) this.box.focus(); } }

  #build() {
    const { app } = this, all = app.open === 'all', p = this.person;
    const name = all ? 'Everyone' : p.name;
    this.log = el('div', { class: 'log', role: 'log', 'aria-label': `Chat with ${name}`, tabIndex: 0 });
    this.box = el('textarea', {
      rows: 1, placeholder: all ? 'Ask the whole team one question' : `Write to ${name}`, 'aria-label': `Message to ${name}`, value: this.typed.get(app.open) ?? '',
      on: {
        input: () => { this.typed.set(app.open, this.box.value); this.#grow(); },
        keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.#send(); } },
      },
    });
    this.button = el('button', { type: 'button', class: 'send', on: { click: () => (this.waiting && !this.box.value.trim() ? app.quiet('stop', { who: app.open }) : this.#send()) } });
    this.root.replaceChildren(
      el('header', {},
        all ? el('span', { class: 'pic many' }, app.state.team.slice(0, 3).map((q) => app.face(q, 80))) : el('span', { class: 'pic' }, app.face(p, 128)),
        el('div', { class: 'who' }, el('h2', {}, name), el('p', {}, all ? `${app.state.team.length} people, one question` : p.role)),
        !all && this.#menu(p),
        el('button', { type: 'button', class: 'round', 'aria-label': 'Close the chat', on: { click: () => this.close() } }, icon('close'))),
      this.log,
      el('form', { on: { submit: (e) => { e.preventDefault(); this.#send(); } } },
        el('div', { class: 'write' }, this.box, this.button),
        el('small', {}, this.#foot())));
    this.#fill();
    this.#grow();
    this.busy(app.open);
  }

  #foot() {
    const { app } = this, s = app.state;
    if (app.open === 'all') return `Everyone answers, so this counts as ${s.team.length} messages on your AI plan.`;
    const p = this.person, brain = s.brains[p.id];
    const parts = s.preview ? [] : [`${p.name} ${REACH[p.access] ?? REACH.read}${p.web ? ', and can search the web' : ''}.`];
    parts.push(brain === 'practice' ? ' Practice mode: these answers are scripted. ' : ` Answers come from ${brainName(brain)} and can be wrong.`);
    if (brain === 'practice') parts.push(el('button', { type: 'button', class: 'link', on: { click: () => app.connect() } }, 'Connect an AI'));
    return parts;
  }

  #menu(p) {
    const { app } = this;
    const shut = () => { menu.open = false; };
    const item = (sign, text, fn, kind) => el('button', { type: 'button', class: kind, on: { click: () => { shut(); fn(); } } }, icon(sign), text);
    const voice = 'speechSynthesis' in window && item('voice', this.aloud ? 'Stop reading replies aloud' : 'Read replies aloud', () => {
      this.aloud = !this.aloud;
      localStorage.setItem('aloud', this.aloud ? 'yes' : 'no');
      if (this.aloud) this.#speak(p, `Hi, it's ${p.name}. I'll read my replies to you.`); else speechSynthesis.cancel();
      this.#build();
    });
    const menu = el('details', { class: 'menu', on: { focusout: (e) => { if (!menu.contains(e.relatedTarget)) shut(); } } },
      el('summary', { class: 'round', 'aria-label': `More about ${p.name}` }, icon('more')),
      el('div', {},
        item('edit', `Change ${p.name}`, () => hireDialog(app, { edit: p })),
        voice,
        item('chat', 'Start a new chat', () => this.#ask(`Start a new chat with ${p.name}?`, `${p.name} forgets this conversation.${app.state.preview ? '' : ' A copy stays in the office folder, under .office/chats.'}`, 'Start a new chat', () => app.quiet('fresh', { who: p.id }))),
        !app.state.preview && item('save', 'Save this chat as a file', () => this.#save(p)),
        item('box', `Fire ${p.name}`, () => fireDialog(app, p), 'fire')));
    return menu;
  }

  #save(p) {
    const lines = this.app.state.chats[p.id] ?? [];
    if (!lines.length) { this.app.note(`You have not talked to ${p.name} yet.`); return; }
    const name = (l) => (l.who === 'you' ? this.app.state.settings.boss || 'You' : this.app.known(l.who)?.name ?? l.who);
    const text = lines.filter((l) => l.kind !== 'trouble').map((l) => `${name(l)}, ${new Date(l.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}\n${l.text}`).join('\n\n');
    const link = el('a', { href: URL.createObjectURL(new Blob([`Chat with ${p.name}, ${p.role}\n\n${text}\n`], { type: 'text/plain;charset=utf-8' })), download: `Chat with ${p.name}.txt` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  #ask(title, text, yes, fn) {
    this.app.dialog((shut) => el('div', { class: 'sheet small' }, el('h2', {}, title), el('p', {}, text),
      el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'button', class: 'main', on: { click: () => { shut(); fn(); } } }, yes))));
  }

  #fill() {
    const { app } = this, lines = app.state.chats[app.open] ?? [];
    this.log.replaceChildren();
    if (!lines.length) this.log.append(this.#hello());
    for (const l of lines) this.log.append(this.#entry(l));
    this.live = null;
    this.draft(app.open, true);
    this.log.scrollTop = this.log.scrollHeight;
  }

  #hello() {
    const { app } = this, all = app.open === 'all', p = this.person;
    const ideas = all ? ['What can each of you do for me?', 'What should I be careful about this week?', 'Give me one idea each for a rainy Saturday.'] : p.ask;
    return el('div', { class: 'hello' },
      el('p', {}, all ? 'The whole team comes to the table, and each person gives a short answer.' : p.about),
      ideas.length > 0 && el('div', { class: 'ideas' }, ideas.map((q) => el('button', { type: 'button', on: { click: () => { this.box.value = q; this.typed.set(app.open, q); this.#grow(); this.box.focus(); } } }, q))));
  }

  #entry(l) {
    const { app } = this, when = new Date(l.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    if (l.who === 'you') return el('div', { class: 'msg you', title: when }, prose(l.text));
    if (l.kind === 'trouble') return el('div', { class: 'msg trouble', title: when }, prose(l.text));
    const from = app.known(l.who);
    if (l.kind === 'ask') return el('div', { class: 'msg pass', title: when }, from && app.face(from, 56), el('div', {}, prose(l.text)));
    if (l.kind === 'team') {
      return el('details', { class: 'msg team', title: when },
        el('summary', {}, from && app.face(from, 56), el('span', {}, el('b', {}, `${from?.name ?? l.who} answered`), el('i', {}, plain(l.text).slice(0, 90)))),
        el('div', {}, prose(l.text)));
    }
    const body = el('div', {}, this.#reply(l.text));
    const copy = el('button', { type: 'button', class: 'take', 'aria-label': `Copy what ${from?.name ?? l.who} said`, on: { click: () => copyReply(l.text, body, copy) } }, 'Copy');
    if (app.open !== 'all') return el('div', { class: 'msg', title: when }, body, copy);
    return el('div', { class: 'msg from', title: when }, from && app.face(from, 72), el('div', {}, el('b', {}, from?.name ?? l.who), body, copy));
  }

  // A reply, with the lines that hand work to a teammate shown as slips.
  #reply(text) {
    const out = document.createDocumentFragment();
    let part = [], fenced = false;
    const flush = () => { if (part.join('').trim()) out.append(prose(part.join('\n'))); part = []; };
    for (const line of text.split('\n')) {
      if (/^\s*```/.test(line)) fenced = !fenced;
      const m = !fenced && line.match(/^\s*(?:[-*]\s+)?\**@([\w-]+)\**\s*:\**\s*(.+)$/);
      const to = m && this.app.state.team.find((p) => p.id === m[1].toLowerCase() || p.name.toLowerCase() === m[1].toLowerCase());
      if (to && to.id !== this.app.open) { flush(); out.append(el('div', { class: 'slip' }, this.app.face(to, 56), el('div', {}, el('b', {}, `Passed to ${to.name}`), prose(m[2])))); }
      else part.push(line);
    }
    flush();
    return out;
  }

  line(chat, l) {
    const { app } = this;
    if (chat !== app.open) return;
    const near = this.#near();
    this.log.querySelector('.hello')?.remove();
    if (l.who === chat || chat === 'all') { this.live?.remove(); this.live = null; }
    this.log.append(this.#entry(l));
    if (this.live) this.log.append(this.live);
    if (near || l.who === 'you') this.log.scrollTop = this.log.scrollHeight;
    if (this.aloud && l.kind === 'say' && l.who === chat) this.#speak(this.person, plain(l.text.replace(/^\s*@[\w-]+:.*$/gm, '')));
  }

  draft(who) {
    const { app } = this;
    if (who !== app.open || app.open === 'all') return;
    const st = app.status(who), busy = st.doing > 0 && st.doing < DOING.ready;
    if (!busy) { this.live?.remove(); this.live = null; return; }
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      if (who !== app.open) return;
      const now = app.status(who);
      if (!(now.doing > 0 && now.doing < DOING.ready)) return;
      const near = this.#near();
      this.live ??= el('div', { class: 'msg live' });
      const doing = now.step || (now.draft ? '' : `${this.person.name} is thinking`);
      this.live.replaceChildren(...[now.draft && this.#reply(now.draft), doing && el('p', { class: 'step' }, doing)].filter(Boolean));
      if (this.live.parentNode !== this.log) this.log.append(this.live);
      if (near) this.log.scrollTop = this.log.scrollHeight;
    });
  }

  busy(who) {
    const { app } = this;
    if (app.open === 'all') this.waiting = false;
    else if (who === app.open) { const d = app.status(who).doing; this.waiting = d > 0 && d < DOING.ready; this.draft(who); }
    else return;
    const stop = this.waiting && !this.box.value.trim();
    this.button.replaceChildren(icon(stop ? 'stop' : 'send'));
    this.button.setAttribute('aria-label', stop ? `Stop ${this.person?.name}` : 'Send');
    this.button.title = stop ? 'Stop' : 'Send';
    this.button.classList.toggle('stop', stop);
  }

  cleared(who) { if (who === this.app.open) this.#fill(); }

  #near() { return this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 90; }

  #grow() {
    this.box.style.height = 'auto';
    this.box.style.height = `${Math.min(this.box.scrollHeight + 2, 190)}px`;
    this.busy(this.app.open);
  }

  async #send() {
    const { app } = this, text = this.box.value.trim(), to = app.open;
    if (!text) { this.box.focus(); return; }
    this.box.value = '';
    this.typed.delete(to);
    this.#grow();
    speechSynthesis?.cancel();
    try { await app.call('say', { to, text }); }
    catch { if (app.open === to && !this.box.value) { this.box.value = text; this.#grow(); } this.typed.set(to, text); }
  }

  #speak(p, text) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.slice(0, 1200));
    u.pitch = p.pitch; u.rate = p.rate;
    speechSynthesis.speak(u);
  }
}
