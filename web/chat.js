// The chat panel: one conversation at a time, with a co-worker or in the meeting room.
import { nameTag } from './names.js';
import { el, icon, prose, plain, copyReply, handoff, handsOver, forYou, forLater, withoutHandoffs, withoutNotes, save, goesBy } from './kit.js';
import { saveAs, worthSaving } from './saveas.js';
import { canHear, voice, voiceDialog, listen, listening, doneTalking, stopListening, speak, hush, obey } from './voice.js';
import { DOING } from './world.js';
import { hireDialog } from './hire.js';
import { askForIntern, internOf, wishCard } from './interns.js';
import { brainName } from './connect.js';
import { fireDialog } from './board.js';
import { sopDialog, sopIn } from './handbook.js';
import { answerBox, jobStrip } from './plan.js';
import { screenDialog } from './screens.js';
import { fileCards, linkFiles, cabinetDialog } from './files.js';
import { sourceLine } from './sources.js';
import { proposed, words } from './dates.js';
import { notebookDialog, lessonCard } from './notebook.js';
import { wordsIn, droppedFiles } from './hand.js';
import { did } from './job.js';
import { breakOf } from './run.js';

const when = (at) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const REACH = {
  talk: 'can only talk, and sees none of your files',
  read: 'can read the shared folder, but not change it',
  write: 'can read and change files in the shared folder',
  asks: 'can read the shared folder and add files. A change to a file that is already there waits for your yes',
  full: 'can change files and run programs on this computer',
};

// How a meeting can go: how often each person speaks. After a discussion one of them writes notes.
const WAYS = [
  { rounds: 1, name: 'One answer each', about: 'All at once, without hearing each other.' },
  { rounds: 2, name: 'Discuss', about: 'They speak in turn and react to each other. Then one of them writes down what was decided.' },
  { rounds: 3, name: 'Discuss longer', about: 'The same, with one more round for things people do not agree on.' },
];

// A click next to an open menu closes it.
document.addEventListener('pointerdown', (e) => { for (const m of document.querySelectorAll('.menu[open]')) if (!m.contains(e.target)) m.open = false; }, true);

// What people say most when something is not right.
const WRONG = ['Too long.', 'Not what I asked for.', 'Wrong tone.', 'This is not true: '];

export class Chat {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.typed = new Map();
    // Files that go along with the next message, by who it is for.
    this.held = new Map();
    // The answer you are correcting, by who gave it.
    this.fixes = new Map();
    // Who stays at their desk, and how the next meeting goes.
    this.away = new Set();
    this.way = Number(localStorage.getItem('way')) || 2;
    this.aloud = localStorage.getItem('aloud') === 'yes';
    // Who you last spoke to with your voice. They answer aloud.
    this.byVoice = null;
    // An earlier chat that you are reading, or `list` for the list of them.
    this.old = null;
    document.addEventListener('speaking', (e) => { this.reading = e.detail; this.#soon(); });
    // A file can be dropped anywhere on the chat.
    let over = 0;
    const dragged = (e) => e.dataTransfer?.types.includes('Files') && this.app.open && !this.old;
    root.addEventListener('dragenter', (e) => { if (dragged(e)) { e.preventDefault(); over++; root.classList.add('dropping'); } });
    root.addEventListener('dragover', (e) => { if (dragged(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('dragleave', () => { if (over && !--over) root.classList.remove('dropping'); });
    root.addEventListener('drop', (e) => { over = 0; root.classList.remove('dropping'); if (dragged(e)) { e.preventDefault(); this.hold(droppedFiles(this.app, e.dataTransfer)); } });
    // A picture from the clipboard, such as a screenshot.
    root.addEventListener('paste', (e) => { const files = [...(e.clipboardData?.files ?? [])]; if (files.length && this.box?.contains(e.target)) { e.preventDefault(); this.hold(files); } });
  }

  get person() { return this.app.person(this.app.open); }

  show(id) {
    if (this.app.open === id) { this.box?.focus(); return; }
    this.#quiet();
    this.old = null;
    this.app.open = id;
    this.root.hidden = false;
    this.#build();
    document.body.classList.add('talking');
    this.app.moved();
    this.box.focus({ preventScroll: true });
  }

  // Opens the chat with someone, with a message ready to change and send.
  offer(id, text) {
    this.show(id);
    this.box.value = text;
    this.typed.set(id, text);
    this.#grow();
    this.box.focus();
  }

  close() {
    const was = this.app.open;
    this.app.open = null;
    this.root.hidden = true;
    document.body.classList.remove('talking');
    this.#quiet();
    this.app.moved();
    // Whoever walks around goes on with the keys, and the space bar is for what stands in front of them.
    if (this.app.walk?.on) document.activeElement?.blur(); else document.querySelector(`#cards [data-id="${was}"] button`)?.focus({ preventScroll: true });
  }

  // After the team or the settings change.
  refresh() { if (this.app.open) { const at = document.activeElement === this.box; this.#build(); if (at) this.box.focus(); } }

  #build() {
    this.#hold();
    const { app } = this, all = app.open === 'all', p = this.person;
    const name = all ? 'the meeting room' : p.name;
    this.log = el('div', { class: 'log', role: 'log', 'aria-label': `Chat with ${name}`, tabIndex: 0 });
    // A bar above the box, such as the one that says who waits for you, takes room from the list. What
    // was said last stays in sight.
    let end = true;
    this.log.addEventListener('scroll', () => { end = this.#near(); }, { passive: true });
    new ResizeObserver(() => { if (end && !this.old) this.log.scrollTop = this.log.scrollHeight; }).observe(this.log);
    this.box = el('textarea', {
      rows: 1, placeholder: `Write to ${name}`, 'aria-label': `Message to ${name}`, value: this.typed.get(app.open) ?? '',
      on: {
        input: () => { this.#hold(); this.typed.set(app.open, this.box.value); this.#grow(); },
        keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.#send(); } },
      },
    });
    this.button = el('button', { type: 'button', class: 'send', on: { click: () => (this.button.classList.contains('stop') ? app.quiet('stop', { who: app.open }) : this.#send()) } });
    this.clip = el('input', { type: 'file', multiple: true, hidden: true, on: { change: () => { this.hold([...this.clip.files]); this.clip.value = ''; } } });
    this.hands = el('div', { class: 'held' });
    this.mic = canHear && el('button', { type: 'button', class: 'mic', on: { click: () => this.hear() } }, icon('mic'));
    this.root.replaceChildren(
      el('header', {},
        all ? this.pics = el('span', { class: 'pic many' }) : el('span', { class: 'pic' }, app.face(p, 128)),
        all ? el('div', { class: 'who' }, el('h2', {}, 'Meeting room'), this.sub = el('p', {})) : nameTag(app, p),
        all ? this.#roomMenu() : this.#menu(p),
        el('button', { type: 'button', class: 'round', 'aria-label': 'Close the chat', on: { click: () => this.close() } }, icon('close'))),
      this.top = el('div', { class: 'strip' }),
      this.log,
      this.tray = el('div', { class: 'tray' }),
      this.form = el('form', { on: { submit: (e) => { e.preventDefault(); this.#send(); }, pointerdown: (e) => { if (!this.button.contains(e.target)) this.#hold(); }, keydown: () => this.#hold() } },
        this.hands,
        el('div', { class: 'write' }, this.clipper = el('button', { type: 'button', class: 'mic', title: 'Add a photo or file', 'aria-label': 'Add a photo or file', on: { click: () => this.clip.click() } }, icon('clip')), this.clip, this.box, this.mic, this.button),
        this.soon = el('p', { class: 'soon', role: 'status', hidden: true }),
        this.foot = el('small', {}, !all && this.#foot())));
    this.root.dataset.drop = all ? 'Drop it here for everyone' : `Drop it here for ${name}`;
    this.#hands();
    this.#fill();
    if (all) this.meeting(); else this.planned();
    this.#grow();
    this.busy(app.open);
    this.#soon();
  }

  // Keeps files ready to go with the next message to whoever you are talking to.
  hold(files) {
    const to = this.app.open;
    if (!to || !files.length) return;
    const all = [...(this.held.get(to) ?? []), ...files];
    if (all.length > 10) this.app.note('Ten files at a time is the most. The first ten are ready.');
    this.held.set(to, all.slice(0, 10));
    this.#hands();
    this.busy(to);
    this.box.focus({ preventScroll: true });
  }

  #hands() {
    const to = this.app.open, files = this.held.get(to) ?? [], wrong = this.fixes.get(to);
    this.box.placeholder = wrong ? 'What was not right?' : `Write to ${to === 'all' ? 'the meeting room' : this.person.name}`;
    this.hands.replaceChildren(...(wrong ? [this.#fixing(wrong)] : []), ...files.map((f) => el('span', {}, icon('clip'), el('b', {}, f.name), el('button', { type: 'button', 'aria-label': `Leave out ${f.name}`, on: { click: () => { this.held.set(to, files.filter((x) => x !== f)); this.#hands(); this.busy(to); } } }, icon('close')))));
    this.hands.hidden = !files.length && !wrong;
  }

  // You say in the box what was not right about answer `l`, or with nothing, you let it be.
  #fix(l) {
    const to = this.app.open;
    if (l) this.fixes.set(to, l); else this.fixes.delete(to);
    this.#hands();
    this.busy(to);
    this.box.focus({ preventScroll: true });
  }

  #fixing(l) {
    const add = (words) => { this.box.value = `${this.box.value.trim()} ${words}`.trimStart(); this.typed.set(this.app.open, this.box.value); this.#grow(); this.busy(this.app.open); this.box.focus({ preventScroll: true }); };
    return el('div', { class: 'fixing' },
      el('div', {}, el('b', {}, 'What was not right?'), el('i', {}, plain(l.text))),
      el('button', { type: 'button', 'aria-label': 'Let it be', on: { click: () => this.#fix(null) } }, icon('close')),
      el('p', {}, WRONG.map((w) => el('button', { type: 'button', on: { click: () => add(w) } }, w.replace(/[.: ]+$/, '')))));
  }

  // Listens, and puts what you say in the box. `again` is for when it goes on by itself.
  hear(again = false) {
    const { app } = this, to = app.open;
    if (listening()) { doneTalking(); return; }
    if (!canHear || this.box.disabled) return;
    if (!voice.where) { voiceDialog(app, () => this.hear()); return; }
    this.#hold();
    const before = this.box.value.trim(), box = this.box;
    const put = (text) => { this.typed.set(to, text); if (app.open === to) { this.box.value = text; this.#grow(); } };
    listen({
      names: app.state.team.map((p) => p.name), patience: again ? 6000 : undefined,
      words: (t) => put(`${before} ${t}`.trim()),
      done: (readings, why) => {
        this.#soon();
        if (why) app.note(why, true);
        if (app.open !== to || this.box !== box && !this.box) return;
        if (!readings.length) { put(before); if (!why && !again) app.note('I did not hear anything.'); return; }
        // After words you typed, all of it belongs to the message.
        if (before) { this.spoken(`${before} ${readings[0]}`); return; }
        put('');
        const o = obey(app, readings, to);
        if (o.do === 'say') this.spoken(o.text);
      },
    });
    this.#soon();
  }

  // A message that was spoken. It goes out by itself after a moment, unless you touch it. A new
  // meeting always waits for you, because it can take many answers from your plan.
  spoken(text) {
    const { app } = this, to = app.open;
    this.box.value = text;
    this.typed.set(to, text);
    this.#grow();
    this.box.focus({ preventScroll: true });
    this.voiced = true;
    if (voice.send && !(to === 'all' && !app.state.meeting)) this.going = setTimeout(() => { this.going = 0; if (app.open === to) this.#send(); }, 2600);
    this.#soon();
  }

  // Keeps a spoken message from going out.
  #hold() {
    if (!this.going) return;
    clearTimeout(this.going);
    this.going = 0;
    this.#soon();
  }

  #quiet() { this.#hold(); stopListening(); hush(); this.byVoice = null; this.voiced = false; }

  // The line under the box: whether it listens, sends or reads.
  #soon() {
    if (!this.soon || !this.app.open) return;
    const on = listening(), what = on ? 'Listening. It stops when you are quiet.' : this.going ? 'Sending it in a moment.' : this.reading ? `${this.person?.name ?? 'Someone'} is talking.` : '';
    const stop = on ? ['Done', doneTalking] : this.going ? ['Wait, let me change it', () => this.box.focus()] : ['Stop', hush];
    this.soon.hidden = !what;
    this.soon.replaceChildren(...(what ? [el('span', {}, what), el('button', { type: 'button', class: 'link', on: { click: stop[1] } }, stop[0])] : []));
    this.foot.hidden = !!what || (this.app.open === 'all' && !!this.app.state.meeting);
    this.root.querySelector('.write').classList.toggle('going', !!this.going);
    if (!this.mic) return;
    this.mic.classList.toggle('on', on);
    this.mic.setAttribute('aria-pressed', on);
    this.mic.title = on ? 'Stop listening' : 'Speak';
    this.mic.setAttribute('aria-label', this.mic.title);
  }

  #foot() {
    const { app } = this, s = app.state;
    const p = this.person, brain = s.brains[p.id];
    const parts = s.preview ? [] : [p.access === 'write' && s.settings.ask !== false ? `${p.name} ${REACH.asks}.${p.web ? ` ${p.name} can search the web.` : ''}` : `${p.name} ${REACH[p.access] ?? REACH.read}${p.web ? ', and can search the web' : ''}.`];
    parts.push(brain === 'practice' ? ' Practice mode: these answers are scripted. ' : ` Answers come from ${brainName(brain)} and can be wrong.`);
    if (brain === 'practice') parts.push(el('button', { type: 'button', class: 'link', on: { click: () => app.connect() } }, 'Connect an AI'));
    return parts;
  }

  // The people who are called in, in the order of the list.
  get guests() { return this.app.state.team.filter((p) => this.#comes(p)); }
  // Everyone comes in unless you say so, but an intern only if you say so. `away` holds whoever you
  // pressed.
  #comes(p) { return this.away.has(p.id) === !!p.mentor; }

  // Everything in the panel that changes while a meeting goes on.
  meeting() {
    const { app } = this, m = app.state.meeting;
    if (app.open !== 'all' || this.old) return;
    this.strip();
    const name = (id) => app.known(id)?.name ?? id, now = m?.now.map(name) ?? [];
    const busy = !!m && (m.quick || m.writing);
    this.sub.textContent = m ? `${m.who.length} ${m.who.length === 1 ? 'person' : 'people'} in here` : 'Nobody in here';
    this.pics.replaceChildren(...(m ? m.who.map(app.known).filter(Boolean) : this.guests).slice(0, 3).map((q) => app.face(q, 80)));
    this.box.placeholder = !m ? 'What is the meeting about?' : busy ? 'Wait until they are done' : 'Say something to the room';
    this.box.disabled = busy;
    this.button.disabled = busy;
    if (this.mic) this.mic.disabled = busy;
    this.clipper.disabled = busy;
    this.tray.replaceChildren(...(m ? this.#floor(m, now) : this.#invite()));
    this.foot.replaceChildren(...(m ? [] : [this.#price()].flat()));
    this.#soon();
    for (const p of app.state.team) if (m?.now.includes(p.id)) this.draft(p.id);
    if (!m) { this.live?.remove(); this.live = null; }
    this.busy('all');
  }

  // While a meeting is on: whose turn it is, and the two ways to finish.
  #floor(m, now) {
    const { app } = this;
    const step = m.quick ? 'One answer each' : m.writing ? 'Last step' : `Round ${m.round} of ${m.rounds}`;
    const doing = m.quick ? `${now.length} still to answer` : m.writing ? `${now[0] ?? 'Someone'} is writing the notes` : `${now[0] ?? 'Someone'} has the floor`;
    return [el('div', { class: 'floor' },
      el('p', { role: 'status' }, el('b', {}, step), doing),
      !m.quick && !m.writing && (m.left > 0 || m.round < m.rounds) && el('button', { type: 'button', title: 'The one who is speaking finishes, and then the notes are written', on: { click: (e) => { e.target.disabled = true; app.quiet('wrap'); } } }, 'Wrap up'),
      el('button', { type: 'button', class: 'stop', title: 'Everyone goes back to their desk, and there are no notes', on: { click: () => app.quiet('stop', { who: 'all' }) } }, 'End meeting'))];
  }

  // Before a meeting: who comes in, and how they talk.
  #invite() {
    const { app } = this, few = this.guests.length < 2, way = few ? 1 : this.way;
    const seat = (p) => el('button', {
      type: 'button', 'aria-pressed': String(this.#comes(p)), title: p.role,
      on: { click: () => { if (!this.away.delete(p.id)) this.away.add(p.id); this.meeting(); this.tray.querySelector(`[data-id="${p.id}"]`)?.focus(); } }, data: { id: p.id },
    }, app.face(p, 80), el('span', {}, p.name));
    const plan = el('details', { class: 'plan', open: this.planning ?? !app.state.chats.all?.length },
      el('summary', { on: { click: () => { this.planning = !plan.open; } } }, el('b', {}, `${this.guests.length} of ${app.state.team.length} come in`), WAYS[way - 1].name),
      el('fieldset', { class: 'seats' }, el('legend', {}, 'Who comes in?'), app.state.team.map(seat)),
      el('fieldset', { class: 'ways' }, el('legend', {}, 'How do they talk?'), WAYS.map((w) => el('label', {},
        el('input', { type: 'radio', name: 'way', value: w.rounds, checked: w.rounds === way, disabled: few && w.rounds > 1, on: { change: () => { this.way = w.rounds; localStorage.setItem('way', w.rounds); this.meeting(); this.tray.querySelector('input:checked').focus(); } } }), el('span', {}, w.name))),
        el('p', {}, few ? 'A discussion needs at least two people.' : WAYS[way - 1].about)));
    return [plan];
  }

  // What the next meeting takes from the AI plan.
  #price() {
    const { app } = this, s = app.state, guests = this.guests;
    const paid = guests.filter((p) => s.brains[p.id] === 'claude' || s.brains[p.id] === 'chatgpt').length, way = guests.length < 2 ? 1 : this.way;
    if (!guests.length) return 'Choose at least one person.';
    if (!paid && guests.some((p) => s.brains[p.id] === 'command')) return 'Answers come from your own program and can be wrong.';
    if (!paid) return ['Practice mode: they follow a script. ', el('button', { type: 'button', class: 'link', on: { click: () => app.connect() } }, 'Connect an AI')];
    if (way === 1) return `This takes ${paid} ${paid === 1 ? 'answer' : 'answers'} from your AI plan. Answers can be wrong.`;
    const then = s.settings.auto ? ' The jobs that come out of it start by themselves and take more.' : '';
    return `This takes up to ${paid * way + 1} answers from your AI plan: ${paid} people, ${way} times each, and the notes.${then} Answers can be wrong.`;
  }

  #roomMenu() {
    const { app } = this;
    return this.#more('the meeting room', (item) => [
      item('note', 'The team’s notebook', () => notebookDialog(app, 'all')),
      !app.state.preview && item('save', 'Save this meeting as a file', () => this.#save()),
      item('close', 'Clear the meeting room', () => this.#ask('Clear the meeting room?', 'The team forgets the notes. You can still read the meeting under "Past meetings", and the to-do list stays.', 'Clear it', () => app.quiet('fresh', { who: 'all' }))),
    ]);
  }

  // The menu behind the three dots.
  #more(about, items) {
    const shut = () => { menu.open = false; };
    const item = (sign, text, fn, kind) => el('button', { type: 'button', class: kind, on: { click: () => { shut(); fn(); } } }, icon(sign), text);
    // It closes with a click next to it, when the focus goes elsewhere, or with Escape. In Safari a
    // button that is clicked does not get the focus, so a focus that goes nowhere means nothing:
    // closing then would take the button away before the click arrives.
    const menu = el('details', { class: 'menu', on: {
      focusout: (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) shut(); },
      keydown: (e) => { if (e.key === 'Escape' && menu.open) { e.stopPropagation(); shut(); menu.querySelector('summary').focus(); } },
    } },
      el('summary', { class: 'round', 'aria-label': `More about ${about}` }, icon('more')),
      el('div', {}, items(item)));
    return menu;
  }

  #menu(p) {
    const { app } = this;
    const voice = (item) => 'speechSynthesis' in window && item('voice', this.aloud ? 'Stop reading replies aloud' : 'Read replies aloud', () => {
      this.aloud = !this.aloud;
      localStorage.setItem('aloud', this.aloud ? 'yes' : 'no');
      this.#build();
      if (this.aloud) speak(p, `Hi, it's ${p.name}. I'll read my replies to you.`); else hush();
    });
    return this.#more(p.name, (item) => [
      item('screen', `Watch ${p.name}’s screen`, () => screenDialog(app, p.id)),
      item('note', `${p.name}’s notebook`, () => notebookDialog(app, p.id)),
      item('files', `What ${p.name} made`, () => cabinetDialog(app, { who: p.id })),
      item('edit', 'Change name, job or look', () => hireDialog(app, { edit: p })),
      p.mentor ? item('check', `Take ${p.name} on for good`, () => hireDialog(app, { edit: p, good: true }))
        : internOf(app, p.id) ? item('people', `Talk to ${internOf(app, p.id).name}, the intern`, () => this.show(internOf(app, p.id).id)) : item('people', `Get ${p.name} an intern`, () => askForIntern(app, p.id)),
      voice(item),
      item('chat', 'Start a new chat', () => this.#anew()),
      !app.state.preview && item('save', 'Save this chat as a file', () => this.#save(p)),
      item('box', p.mentor ? 'End the internship' : `Fire ${p.name}`, () => fireDialog(app, p), 'fire'),
    ]);
  }

  // Saves the chat with `p`, or what was said in the meeting room.
  #save(p, lines = this.app.state.chats[p?.id ?? 'all'] ?? []) {
    const { app } = this, title = p ? `Chat with ${p.name}` : 'Meeting';
    if (!lines.length) { app.note(p ? `You have not talked to ${p.name} yet.` : 'There has been no meeting yet.'); return; }
    const name = (l) => (l.who === 'you' ? app.state.settings.boss || 'You' : app.known(l.who)?.name ?? l.who);
    const text = lines.filter((l) => l.kind !== 'trouble' && l.kind !== 'end').map((l) => `${name(l)}${l.kind === 'notes' ? ' wrote the notes' : ''}, ${new Date(l.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}\n${p ? l.text : this.names(l.text)}`).join('\n\n');
    save(app, `${title}.txt`, new Blob([`${title}${p ? `, ${p.role}` : ''}\n\n${text}\n`], { type: 'text/plain;charset=utf-8' }));
  }

  #ask(title, text, yes, fn) {
    this.app.dialog((shut) => el('div', { class: 'sheet small' }, el('h2', {}, title), el('p', {}, text),
      el('div', { class: 'row end' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'button', class: 'main', on: { click: () => { shut(); fn(); } } }, yes))));
  }

  #fill() {
    this.strip();
    if (this.old) { this.#past(); return; }
    const { app } = this, lines = app.state.chats[app.open] ?? [];
    this.log.replaceChildren();
    if (!lines.length) this.log.append(this.#hello());
    for (const l of lines) this.log.append(this.#entry(l));
    this.live = null;
    this.draft(this.#speaker);
    this.log.scrollTop = this.log.scrollHeight;
  }

  #hello() {
    const { app } = this, all = app.open === 'all', p = this.person;
    const ideas = all ? ['What should we do first this week, and what can wait?', 'I want to raise my prices. Is that a good idea?', 'Plan a small open day for our customers.'] : p.ask;
    return el('div', { class: 'hello' },
      el('p', {}, all ? 'Say what the meeting is about. They walk in, sit down and talk it through, and you can speak up at any time. Everyone remembers the notes afterwards.' : p.about),
      ideas.length > 0 && el('div', { class: 'ideas' }, ideas.map((q) => el('button', { type: 'button', on: { click: () => { this.box.value = q; this.typed.set(app.open, q); this.#grow(); this.box.focus(); } } }, q))));
  }

  #entry(l) {
    const { app } = this, time = when(l.at);
    if (l.kind === 'end') return el('p', { class: 'msg aside', title: time }, l.text);
    if (l.kind === 'answer') { const [q, ...rest] = l.text.split('\n\n'); return el('div', { class: 'msg you', title: time }, el('small', {}, q), prose(rest.join('\n\n'))); }
    if (l.who === 'you') return l.files?.length ? el('div', { class: 'gave', title: time }, fileCards(app, l.files, true), el('div', { class: 'msg you' }, linkFiles(app, el('div', {}, prose(l.text))))) : el('div', { class: 'msg you', title: time }, linkFiles(app, el('div', {}, prose(l.text))));
    const from = app.known(l.who);
    if (l.kind === 'trouble') return el('div', { class: 'msg trouble', title: time }, app.open === 'all' && el('b', {}, from?.name ?? l.who), prose(l.text));
    if (l.kind === 'ask') return el('div', { class: 'msg pass', title: time }, from && app.face(from, 56), el('div', {}, prose(l.text)));
    if (l.kind === 'team') {
      const answered = (l) => { const text = el('div', {}, prose(l.text)); return el('div', {}, text, fileCards(app, l.files, false, l.text), sourceLine(app, l, text, false)); };
      return el('details', { class: 'msg team', title: time },
        el('summary', {}, from && app.face(from, 56), el('span', {}, el('b', {}, `${from?.name ?? l.who} answered`), el('i', {}, plain(l.text).slice(0, 90)))),
        answered(l));
    }
    if (l.kind === 'pass') return el('p', { class: 'msg aside', title: time }, `${from?.name ?? l.who} has nothing to add.`);
    if (l.kind === 'notes') return this.#notes(l, from, time);
    const room = app.open === 'all', body = linkFiles(app, el('div', {}, room ? prose(this.names(l.text)) : this.#reply(l.text)));
    const copy = el('button', { type: 'button', class: 'take', 'aria-label': `Copy what ${from?.name ?? l.who} said`, on: { click: () => copyReply(room ? this.names(l.text) : l.text, body, copy) } }, 'Copy');
    const [saver, kinds] = this.#saver(withoutHandoffs(withoutNotes(room ? this.names(l.text) : l.text), app.state.settings.boss), `Answer from ${from?.name ?? 'a co-worker'}`);
    if (!room) {
      const sop = sopIn(l.text);
      return el('div', { class: 'msg', title: time }, body, fileCards(app, l.files, false, l.text), sourceLine(app, l, body, !this.old), this.#noted(l), l.lesson ? lessonCard(app, l) : null, l.wants && !this.old ? wishCard(app, l) : null, copy, !this.old && el('button', { type: 'button', class: 'take', 'aria-label': `Say what was not right about this answer`, on: { click: () => this.#fix(l) } }, 'Not right?'), sop && el('button', { type: 'button', class: 'take', on: { click: () => sopDialog(app, sop) } }, 'Put in the handbook'), saver, kinds);
    }
    return el('div', { class: 'msg from', title: time }, from && app.face(from, 72), el('div', {}, el('b', {}, from?.name ?? l.who), body, fileCards(app, l.files, false, l.text), sourceLine(app, l, body, false), copy, saver, kinds));
  }

  // A longer answer can become a file for Word, Excel or PowerPoint.
  #saver(text, name) {
    return worthSaving(text) ? saveAs(this.app, { name, calm: true, read: async () => ({ text }) }) : [null, null];
  }

  // What they wrote down about you, with the way to correct it.
  #noted(l) {
    if (!l.noted?.length || !this.person) return null;
    return el('button', { type: 'button', class: 'noted', title: 'Open the notebook', on: { click: () => notebookDialog(this.app, l.who) } }, icon('note'), el('span', {}, el('b', {}, 'Wrote down'), l.noted.join(' ')));
  }

  // In the meeting room people write `@otto` to call on someone. You read the name.
  names(text) {
    let out = text.replace(/(^|[^\w@/.])@([\w-]*\w)/g, (all, before, id) => { const p = this.app.known(id.toLowerCase()); return p ? before + p.name : all; });
    for (const you of ['the boss', 'The boss', this.app.state.settings.boss]) if (you) out = out.replaceAll(`@${you}`, you);
    return out;
  }

  // What a meeting ended with. Each job in it can be given out from here.
  #notes(l, from, time) {
    const { app } = this, text = this.names(l.text);
    const on = (id, job) => app.state.plan.find((t) => t.who === id && t.text.split('\n\nYour answer: ')[0] === job);
    const press = (words, fn, kind = 'give') => el('button', { type: 'button', class: kind, on: { click: fn } }, words);
    // How far the job is, if it is on the to-do list. Older notes offer to ask.
    const step = (to, job) => {
      const t = on(to.id, job), go = () => this.show(to.id);
      if (!t) return press(`Ask ${to.name} to start`, () => this.offer(to.id, `From the meeting: ${this.names(job)}`));
      return { todo: () => press(`Ask ${to.name} to start`, (e) => { e.target.disabled = true; app.call('todo', { act: 'start', ids: [t.id] }).catch(() => { e.target.disabled = false; }); }),
        doing: () => press(`${to.name} is on it`, go, 'give calm'), asks: () => press(`${to.name} needs your answer`, go, 'give hot'), ready: () => press('Finished. Look at it', go), done: () => el('span', { class: 'ticked' }, icon('check'), 'Done') }[t.state]();
    };
    const mine = (q) => {
      const t = on('you', q), said = t?.state === 'done' && t.text.split('\n\nYour answer: ')[1];
      return el('div', { class: 'slip mine' }, el('div', {}, el('b', {}, 'A question for you'), prose(this.names(q)), t?.state === 'asks' ? answerBox(app, t) : said ? el('p', { class: 'ticked' }, icon('check'), said) : null));
    };
    const body = el('div', {}, this.#reply(l.text, (to, job) => el('div', { class: 'slip' }, app.face(to, 56), el('div', {}, el('b', {}, to.name), prose(this.names(job)), step(to, job))), mine));
    const copy = el('button', { type: 'button', class: 'take', 'aria-label': 'Copy the notes', on: { click: () => copyReply(text, body, copy) } }, 'Copy the notes');
    return el('div', { class: 'msg notes', title: time }, el('div', { class: 'by' }, from && app.face(from, 72), el('div', {}, el('b', {}, 'Notes from the meeting'), `Written by ${from?.name ?? l.who}`)), body, copy, ...this.#saver(text.replace(/^(\s*(?:[-*]\s+)?)@you\b\s*:?\s*/gim, '$1Open question: '), `Notes from the meeting, ${new Date(l.at).toLocaleDateString([], { dateStyle: 'medium' })}`));
  }

  // What they want to do later or again. It is on the calendar once you put it there.
  #later(text) {
    const { app } = this, who = app.open, r = proposed(text), slip = el('div', { class: 'slip later' });
    const paint = () => {
      const on = r && app.state.calendar.jobs.some((x) => x.who === who && x.text === r.text);
      slip.replaceChildren(icon('date'), el('div', {}, el('b', {}, r ? words(r) : 'For the calendar'), prose(r ? r.text : text),
        on ? el('span', { class: 'ticked' }, icon('check'), 'On the calendar') : el('button', { type: 'button', class: 'give', on: { click: () => app.plan_job({ who, text, ...r }) } }, 'Put it on the calendar')));
    };
    const heard = () => { if (slip.isConnected) paint(); else document.removeEventListener('calendar', heard); };
    document.addEventListener('calendar', heard);
    paint();
    return slip;
  }

  // A reply, with the lines that hand work to a teammate shown as slips.
  #reply(text, slip = (to, job) => el('div', { class: 'slip' }, this.app.face(to, 56), el('div', {}, el('b', {}, `Passed to ${to.name}`), prose(job))),
    mine = (q) => el('div', { class: 'slip mine' }, el('div', {}, el('b', {}, 'A question for you'), prose(q)))) {
    const out = document.createDocumentFragment();
    let part = [], fenced = false;
    const flush = () => { if (part.join('').trim()) out.append(prose(this.app.open === 'all' ? this.names(part.join('\n')) : part.join('\n'))); part = []; };
    for (const line of text.split('\n')) {
      if (/^\s*```/.test(line)) fenced = !fenced;
      const m = !fenced && handoff(line);
      if (!fenced && !withoutNotes(line) && line.trim()) continue;
      if (m && forLater(m.names)) { flush(); out.append(this.#later(m.job)); continue; }
      if (m && forYou(m.names, this.app.state.settings.boss)) { flush(); out.append(mine(m.job)); continue; }
      const to = m ? this.app.state.team.filter((p) => p.id !== this.app.open && m.names.some((n) => goesBy(p, n))) : [];
      if (to.length) { flush(); out.append(...to.map((p) => slip(p, m.job))); }
      else part.push(line);
    }
    flush();
    return out;
  }

  line(chat, l) {
    const { app } = this;
    if (chat !== app.open || this.old) return;
    const near = this.#near();
    this.log.querySelector('.hello')?.remove();
    if (l.who === chat || (chat === 'all' && l.who !== 'you')) { this.live?.remove(); this.live = null; }
    this.log.append(this.#entry(l));
    if (this.live) this.log.append(this.live);
    if (near || l.who === 'you') this.log.scrollTop = this.log.scrollHeight;
    if (this.log.childElementCount < 3) this.strip();
    const asked = this.byVoice === chat;
    // While teammates work on it, the last word is still to come.
    if (l.kind === 'say' && l.who === chat && !listening() && (this.aloud || (asked && voice.back))) speak(this.person, withoutHandoffs(l.text, app.state.settings.boss), () => { if (asked && voice.again && !handsOver(l.text, app.state.settings.boss) && this.app.open === chat && !this.box.value && !document.hidden) this.hear(true); });
  }

  // Everything that depends on the to-do list.
  planned() {
    const { app } = this;
    if (!app.open || this.old) return;
    if (app.open !== 'all') { const strip = jobStrip(app, app.open); this.tray.replaceChildren(...(strip ? [strip] : [])); this.tray.hidden = !strip; return; }
    // The jobs in the notes show how far they are.
    if (!(app.state.chats.all ?? []).some((l) => l.kind === 'notes')) return;
    const at = this.log.scrollTop, typing = this.log.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value;
    if (typing) return;
    this.#fill();
    this.log.scrollTop = at;
  }

  // The line above the chat: earlier ones, and a way to begin again.
  strip() {
    const { app } = this, all = app.open === 'all';
    if (!app.open) return;
    const past = app.state.past.filter((p) => p.who === app.open), said = app.state.chats[app.open]?.length;
    const b = (sign, text, fn) => el('button', { type: 'button', on: { click: fn } }, icon(sign), text);
    const kids = this.old ? [b('back', all ? 'Back to the meeting room' : 'Back to the chat', () => this.#look(null)), this.old !== 'list' && past.length > 1 && b('list', 'All', () => this.#look('list'))]
      : [past.length > 0 && b('list', all ? `Past meetings (${past.length})` : `Earlier chats (${past.length})`, () => this.#look('list')),
        said > 0 && !(all && app.state.meeting) && b('plus', all ? 'New meeting' : 'Start a new chat', () => this.#anew())];
    this.top.replaceChildren(...kids.filter(Boolean));
    this.top.hidden = !this.top.childElementCount;
  }

  #anew() {
    const { app } = this;
    // The room is cleared when the next meeting starts, so until then you can still read the notes.
    if (app.open === 'all') { this.planning = true; this.meeting(); this.box.focus(); return; }
    if (this.waiting) { app.note(`${this.person.name} is still answering. Wait for that, or press stop first.`, true); return; }
    app.call('fresh', { who: app.open }).then(() => { app.note('A new chat. The last one is under "Earlier chats".'); this.box.focus(); }).catch(() => {});
  }

  // Shows an earlier chat, the list of them, or with nothing the chat of today again.
  async #look(what) {
    const { app } = this, who = app.open;
    if (what?.who) {
      const lines = await fetch(`/api/past/${who}/${what.at}`).then((r) => r.json()).catch(() => []);
      if (app.open !== who) return;
      if (!lines.length) { app.note('That one is not there any more.', true); return; }
      what = { ...what, lines };
    }
    this.#quiet();
    this.old = what;
    this.#build();
    if (what) { this.log.scrollTop = 0; this.log.focus({ preventScroll: true }); } else this.box.focus({ preventScroll: true });
  }

  #past() {
    const { app } = this, all = app.open === 'all', o = this.old;
    this.form.hidden = this.tray.hidden = true;
    this.live = null;
    if (all) {
      this.sub.textContent = o === 'list' ? 'Everything that was said in here' : 'You are reading an earlier meeting';
      this.pics.replaceChildren(...(o.lines ? [...new Set(o.lines.map((l) => l.who))].map(app.known).filter(Boolean) : app.state.team).slice(0, 3).map((q) => app.face(q, 80)));
    }
    if (o === 'list') {
      const past = app.state.past.filter((p) => p.who === app.open).reverse();
      this.log.replaceChildren(el('h3', {}, all ? 'Past meetings' : `Earlier chats with ${this.person.name}`), el('div', { class: 'ideas shelf' }, past.map((p) => el('button', { type: 'button', on: { click: () => this.#look(p) } }, el('b', {}, app.chat.names(p.title) || 'Without words'), el('i', {}, `${when(p.began)}, ${p.lines} ${p.lines === 1 ? 'message' : 'messages'}`)))));
      return;
    }
    const again = () => app.call('resume', { who: app.open, at: o.at }).then(() => this.#look(null)).catch(() => {});
    this.log.replaceChildren(el('div', { class: 'old' }, el('b', {}, all ? 'Meeting' : 'Chat', ` from ${when(o.began)}`),
      el('div', {}, !all && el('button', { type: 'button', on: { click: again } }, 'Go on with this chat'), !app.state.preview && el('button', { type: 'button', on: { click: () => this.#save(this.person, o.lines) } }, 'Save as a file'))),
      ...o.lines.map((l) => this.#entry(l)));
  }

  // Whose words are on their way in this chat. In a quick round there are too many to show.
  get #speaker() { const { app } = this, m = app.state.meeting; return app.open !== 'all' ? app.open : m && !m.quick ? m.now[0] : null; }

  draft(who) {
    const { app } = this;
    if (!who || this.old || who !== this.#speaker) return;
    const st = app.status(who), busy = st.doing > 0 && st.doing < DOING.ready;
    if (!busy) { this.live?.remove(); this.live = null; return; }
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      const id = this.#speaker;
      if (!id || this.old) return;
      const now = app.status(id), room = app.open === 'all', p = app.known(id);
      if (!p || !(now.doing > 0 && now.doing < DOING.ready)) return;
      // Nobody thinks in a coffee break. The line above the field says until when.
      if (breakOf(app, id)) { this.live?.remove(); this.live = null; return; }
      const near = this.#near(), here = now.room === room;
      // They may still be busy with something in another room.
      const doing = !here && now.doing > DOING.thinking ? (room ? `${p.name} finishes something else first` : `${p.name} is speaking in the meeting room`) : now.step || (now.draft ? '' : room && app.state.meeting.writing ? `${p.name} is writing the notes` : `${p.name} is thinking`);
      const parts = [here && now.draft && (room ? prose(this.names(withoutNotes(now.draft))) : this.#reply(now.draft)), doing && el('p', { class: 'step' }, doing)].filter(Boolean);
      if (this.live?.dataset.who !== id) { this.live?.remove(); this.live = null; }
      if (!this.live) {
        this.words = room ? el('div') : null;
        this.live = el('div', { class: room ? 'msg live from' : 'msg live', data: { who: id } }, room && app.face(p, 72), room && el('div', {}, el('b', {}, p.name), this.words));
      }
      (this.words ?? this.live).replaceChildren(...parts);
      if (this.live.parentNode !== this.log) this.log.append(this.live);
      if (near) this.log.scrollTop = this.log.scrollHeight;
    });
  }

  busy(who) {
    const { app } = this;
    if (app.open === 'all') this.waiting = false;
    else if (who === app.open) { const d = app.status(who).doing; this.waiting = d > 0 && d < DOING.ready; this.draft(who); this.planned(); }
    else return;
    const stop = this.waiting && !this.box.value.trim() && !this.held.get(app.open)?.length;
    this.button.replaceChildren(icon(stop ? 'stop' : 'send'));
    this.button.setAttribute('aria-label', stop ? `Stop ${this.person?.name}` : 'Send');
    this.button.title = stop ? 'Stop' : 'Send';
    this.button.classList.toggle('stop', stop);
  }

  cleared(who) { if (who === this.app.open) { this.#fill(); if (!this.old && who !== 'all') this.planned(); } }

  #near() { return this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 90; }

  #grow() {
    this.box.style.height = 'auto';
    this.box.style.height = `${Math.min(this.box.scrollHeight + 2, 190)}px`;
    this.busy(this.app.open);
  }

  async #send() {
    const { app } = this, text = this.box.value.trim(), to = app.open, files = this.held.get(to) ?? [];
    const wrong = this.fixes.get(to);
    if (!text && (wrong || !files.length)) { this.box.focus(); return; }
    if (this.sending) return;
    if (to === 'all' && !text) { app.note('Say what the meeting is about as well.'); this.box.focus(); return; }
    if (to === 'all' && !app.state.meeting && !this.guests.length) { app.note('Choose who comes in first.'); return; }
    const spoken = this.voiced;
    this.#hold();
    stopListening();
    this.voiced = false;
    this.byVoice = spoken ? to : null;
    this.box.value = '';
    this.typed.delete(to);
    this.held.delete(to);
    this.fixes.delete(to);
    this.#hands();
    this.#grow();
    hush();
    const call = to === 'all' && !app.state.meeting;
    // Once people are in the room, what they say matters more than who was called.
    if (call) this.planning = undefined;
    const meet = call && { who: this.guests.map((p) => p.id), rounds: this.guests.length < 2 ? 1 : this.way };
    if (await this.give(to, text, files, { spoken, meet, fixes: wrong?.id })) return;
    if (app.open === to && !this.box.value) { this.box.value = text; this.#grow(); }
    this.typed.set(to, text);
    if (files.length) this.held.set(to, files);
    if (wrong) this.fixes.set(to, wrong);
    if (app.open === to) { this.#hands(); this.busy(to); }
  }

  // Hands over files and a message. Says whether it went out. `meet` starts a meeting with it.
  async give(to, text, files = [], { spoken = false, meet = null, fixes = 0 } = {}) {
    const { app } = this, p = app.person(to), talks = p?.access === 'talk';
    this.sending = true;
    try {
      const words = to === 'all' ? '' : await wordsIn(files, talks);
      // Somebody who only talks sees none of the files. Their words can still go along as text.
      if (files.length && talks && !words && !app.state.preview) {
        this.#ask(`Let ${p.name} read files?`, `${p.name} can only talk now, and sees none of your files. To look at ${files.length === 1 ? files[0].name : 'these files'}, ${p.name} has to be able to read the shared folder.`, 'Yes, let them read', async () => {
          try { await app.call('hire', { person: { ...p, access: 'read' }, replacing: true }); } catch { return; }
          app.note(`${p.name} can read the shared folder now. Send it once more.`);
        });
        return false;
      }
      const names = [];
      for (const f of files) { const name = await app.put(f); if (!name) return false; names.push(name); }
      if (to === 'all' && names.length) text = `${text}\n\n${names.length === 1 ? 'The file is' : 'The files are'} in the shared folder: ${names.map((n) => `\`${n}\``).join(', ')}`;
      if (meet) await app.call('meet', { ...meet, text }); else await app.call('say', { to, text, spoken, files: to === 'all' ? [] : names, words, fixes });
      if (names.length) app.caught?.(to);
      did(app, 'gave');
      return true;
    } catch { return false; } finally { this.sending = false; }
  }
}
