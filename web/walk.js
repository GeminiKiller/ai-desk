// Walking around the office yourself. The arrow keys or a click on the floor move you, and whatever
// stands in front of you puts its buttons on a card at the bottom. The 3D world does the walking, in
// world/you.blood. How you look is kept with the decoration of the office.
import { el, icon } from './kit.js';
import { HIT, DESKS, YOU, BUSY, THINGS, thingOf, PETS, petOf, CARE, USED } from './world.js';
import { looksEditor, randomLooks } from './hire.js';
import { deskDialog, deskPapers, cabinetDialog } from './files.js';
import { boardDialog } from './board.js';
import { handbookDialog } from './handbook.js';
import { calendarDialog } from './calendar.js';
import { planDialog } from './plan.js';
import { screensDialog } from './screens.js';

// What the first button says for a thing, and what the card says while you are at it. Where the
// second is missing, it is done in a moment.
const DO = {
  monstera: ['Water it', 'Watering the plant'], palm: ['Water it', 'Watering the plant'], snakeplant: ['Water it', 'Watering the plant'],
  chair: ['Sit down', 'In the lounge chair', 'Get up'], sofa: ['Sit down', 'On the sofa', 'Get up'], beanbag: ['Sit down', 'On the beanbag', 'Get up'],
  bookshelf: ['Read a book', 'Reading', 'Put the book back'], jukebox: ['Dance', 'Dancing', 'Stop dancing'], coffee: ['Make a coffee', 'Making a coffee'],
  tennis: ['Play a game', 'Table tennis', 'Stop playing'], arcade: ['Play', 'At the arcade machine', 'Stop playing'],
  aquarium: ['Feed the fish', 'Feeding the fish'], gong: ['Strike it', 'At the gong'], feedingmat: ['Fill the bowls', 'Filling the bowls'], toybasket: ['Throw the ball', 'Throwing the ball'],
};
const the = (kind) => `the ${THINGS[thingOf(kind)].name.toLowerCase()}`;
const KEYS = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const touch = matchMedia('(pointer: coarse)');
// Where keys have work of their own to do.
const types = (e) => e.target.closest?.('input, textarea, select, [contenteditable], [role=tablist], [role=radiogroup], .log, dialog');

export class Walk {
  constructor(app, view) {
    this.app = app;
    this.view = view;          // has the 3D world
    this.on = false;
    this.down = new Set();     // the keys that are held
    this.shown = null;         // what is on the card, as one line of text
    this.here = el('div', { class: 'here' });
    this.hint = el('p', {});
    this.card = el('section', { id: 'walk', hidden: true, 'aria-label': 'Walking around' }, this.here, el('div', { class: 'foot' }, this.hint,
      el('button', { type: 'button', on: { click: () => this.dress() } }, icon('edit'), 'How you look'),
      el('button', { type: 'button', class: 'out', on: { click: () => this.stop() } }, icon('close'), 'Stop walking')));
    this.say = el('p', { hidden: true });
    this.tag = el('div', { class: 'tag me', hidden: true }, this.say, el('span', {}, this.name = el('b')));
    document.getElementById('tags').append(this.tag);
    document.body.append(this.card);
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    for (const n of ['blur', 'visibilitychange']) addEventListener(n, () => this.rest());
  }

  get world() { return this.view.world; }
  get looks() { return this.app.decor.now.me; }

  start() {
    const { app, world } = this;
    if (!world) { app.note('This browser cannot draw the 3D office, so there is nowhere to walk.', true); return; }
    if (this.on) return;
    app.decor.close();
    app.decor.leave();
    const first = !this.looks;
    if (first) app.decor.change({ me: randomLooks() });
    this.on = true;
    this.moved = false;
    this.shown = null;
    this.dressed = JSON.stringify(this.looks);
    world.youIn(this.looks);
    document.body.classList.add('walking');
    this.card.hidden = false;
    app.moved();
    this.tick();
    document.activeElement?.blur();
    app.note(first ? 'This is you. You can change how you look, below.' : 'You are in the office.');
  }
  stop() {
    if (!this.on) return false;
    this.on = false;
    this.rest();
    this.card.hidden = this.tag.hidden = true;
    document.body.classList.remove('walking');
    this.world.youOut();
    this.app.moved();
    document.querySelector('#bar [data-do=walk]')?.focus({ preventScroll: true });
    return true;
  }

  // The decoration has changed, here or on another page.
  apply() {
    if (!this.on || !this.looks || JSON.stringify(this.looks) === this.dressed) return;
    this.dressed = JSON.stringify(this.looks);
    this.world.youIn(this.looks);
  }

  // Keys

  key(e, down) {
    if (!this.on) return;
    const to = KEYS[e.code];
    if (!down) { if (this.down.delete(e.code)) this.push(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || types(e) || document.getElementById('dialog').open) return;
    if (to) { e.preventDefault(); this.down.add(e.code); this.push(); }
    // A button that has the focus is pressed by the browser itself.
    else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.target.closest?.('button, a, summary')) { const b = this.here.querySelector('button'); if (b) { e.preventDefault(); b.click(); } }
  }
  push() {
    const [x, y] = [...this.down].reduce(([a, b], k) => [a + KEYS[k][0], b + KEYS[k][1]], [0, 0]);
    this.world.youPush(x, y);
    if (x || y) this.went();
  }
  rest() { if (this.down.size) { this.down.clear(); this.world.youPush(0, 0); } }
  // You know how it works now.
  went() { if (!this.moved) { this.moved = true; this.shown = null; } }

  // Clicks in the room. `at` is where, from -1 to 1. Says whether that was all.
  press(hit, at) {
    const { app, world } = this, kind = hit >= HIT.thing && hit < HIT.pet && this.thing(hit)?.kind;
    if (hit === HIT.none || kind && !THINGS[thingOf(kind)].use) { if (world.youWalk(...at)) this.went(); return true; }
    this.went();
    if (hit === YOU) { world.youDo(YOU); return true; }
    if (hit < DESKS) { const p = this.at(hit); if (p) this.talkTo(p); return true; }
    if (kind) { this.use(hit, kind === 'jukebox' ? 0 : undefined); return true; }
    if (hit >= HIT.pet && hit < HIT.paper) { this.care(hit, CARE.stroke); return true; }
    if (hit === HIT.table) { world.youDo(hit); if (app.state.meeting) app.chat.show('all'); return true; }
    // What hangs on a wall opens at once, and you walk over to it behind that.
    if ([HIT.board, HIT.shelf, HIT.page, HIT.cabinet, HIT.plan, HIT.wall].includes(hit)) world.youDo(hit);
    return false;
  }
  // The words beside the pointer, or nothing if they are the same as always.
  words(hit) {
    if (hit === YOU) return 'You';
    if (hit >= HIT.pet && hit < HIT.paper) { const p = this.pet(hit); return p ? `Stroke ${p.name}` : ''; }
    const t = hit >= HIT.thing && hit < HIT.pet && this.thing(hit), kind = t && THINGS[thingOf(t.kind)];
    return kind?.use ? `${kind.name}: ${this.first(t).toLowerCase()}` : null;
  }

  at(desk) { return this.app.state.team.find((p) => p.desk === desk); }
  thing(hit) { return this.app.decor.now.things[hit - HIT.thing]; }
  pet(hit) { return this.app.decor.now.pets[hit - HIT.pet]; }
  first(t) {
    const kind = THINGS[thingOf(t.kind)];
    return kind.on ? (t.on || this.app.decor.playing.has(t.id) ? kind.on : kind.use) : DO[t.kind]?.[0] ?? kind.use;
  }

  talkTo(p) {
    if (this.app.open === p.id) this.world.focus(p.desk); else this.app.chat.show(p.id);
  }
  // `what` is 1 for the second thing one can do there.
  use(hit, what = 0) {
    const t = this.thing(hit), { said, who } = this.world.youDo(hit, what), name = who.length && this.at(who[0])?.name;
    if (name) this.app.note(`${name} plays against you.`);
    else if (said !== USED.on) this.app.note(this.app.decor.refusal(t, said));
  }
  care(hit, how) {
    const p = this.pet(hit);
    if (!p) return;
    if (this.world.youDo(hit, how).said !== USED.on) this.app.note(`${p.name} is still busy. Give it a moment.`);
  }
  // You asked for it aloud.
  heard(id, what) {
    const hit = HIT.pet + this.app.decor.now.pets.findIndex((p) => p.id === id);
    if (what === 'treat' || what === 'trick') this.ask(id, what); else this.care(hit, what === 'ball' ? CARE.play : CARE.stroke);
  }
  ask(id, what) { if (!this.app.decor.asks(id, what)) this.app.note(`${this.app.decor.petBy(id).name} is still busy. Give it a moment.`); }

  // You said something in a chat.
  spoke(text) {
    if (!this.on) return;
    this.world.youSay(Math.min(5, 1.2 + text.length / 28));
    const short = text.replace(/\s+/g, ' ').trim();
    this.say.textContent = short.length > 84 ? `${short.slice(0, 84).replace(/\s\S*$/, '')} …` : short;
    this.until = performance.now() + 5200;
  }

  // Every frame: what is in front of you now, and where your name goes.
  tick() {
    if (!this.on) return;
    const { world, app } = this, now = world.you();
    // You have got to something that is done in a moment.
    if (now.did && app.decor.thing(now.did)) app.decor.use(now.did);
    const a = world.anchors, i = (DESKS + 1) * 4, called = app.state.settings.boss || 'You';
    if (this.name.textContent !== called) this.name.textContent = called;
    this.tag.hidden = a[i + 2] < 0;
    this.tag.style.transform = `translate(${((a[i] * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - a[i + 1] * 0.5) * innerHeight).toFixed(1)}px)`;
    this.tag.style.zIndex = Math.round(1000 - a[i + 2] * 10);
    this.say.hidden = !(this.until > performance.now());
    const card = this.card_of(now), key = JSON.stringify([card?.title, card?.about, card?.keys.map(([t]) => t), this.moved]);
    if (key !== this.shown) { this.shown = key; this.paint(card); }
  }

  // What the card says: a title, a picture, and buttons with what they do. The first one is also
  // what the space bar does.
  card_of({ busy, hit, mug }) {
    const { app, world } = this, { decor } = app, go = (what) => () => world.youDo(hit, what), stop = () => world.youStop();
    const t = hit >= HIT.thing && hit < HIT.pet && this.thing(hit), pet = hit >= HIT.pet && hit < HIT.paper && this.pet(hit);
    const meeting = [app.state.meeting ? 'Listen to the meeting' : 'Call a meeting', () => app.chat.show('all')];
    if (pet) {
      const pic = () => decor.picture(100 + petOf(pet.kind), pet.coat), kind = PETS[petOf(pet.kind)];
      if (busy === BUSY.way) return { title: `On the way to ${pet.name}`, pic, keys: [['Stop', stop]] };
      if (busy === BUSY.carries) return { title: `You have ${pet.name} ${pet.kind === 'parrot' ? 'on your hand' : 'in your arms'}`, about: 'Walk around together.', pic, keys: [[`Put ${pet.name} down`, stop]] };
      if (busy === BUSY.out) return { title: `Out with ${pet.name}`, about: `${pet.name} comes along.`, pic, keys: [['Stop the walk', stop]] };
      if (busy === BUSY.at) return { title: `With ${pet.name}`, pic, keys: [['Pick up', go(CARE.carry)], ['Stop', stop]] };
      const care = (how) => () => this.care(hit, how);
      return { title: pet.name, about: kind.name, pic, keys: [['Stroke', care(CARE.stroke)], ['Pick up', care(CARE.carry)], ['Throw a ball', care(CARE.play)],
        pet.kind === 'dog' || pet.kind === 'duck' ? ['Go for a walk', care(CARE.walk)] : ['Give a treat', () => this.ask(pet.id, 'treat')]] };
    }
    if (t) {
      const kind = THINGS[thingOf(t.kind)], pic = () => decor.picture(thingOf(t.kind)), [, title, end] = DO[t.kind] ?? [];
      if (busy === BUSY.way) return { title: `On the way to ${the(t.kind)}`, pic, keys: [['Stop', stop]] };
      if (busy === BUSY.at) return { title: title ?? kind.name, pic, keys: [[end ?? 'Stop', stop]] };
      const keys = [[this.first(t), () => this.use(hit)]];
      if (t.kind === 'jukebox' && decor.playing.has(t.id)) keys.unshift(['Dance', () => this.use(hit, 1)]);
      return { title: kind.name, pic, keys };
    }
    if (hit === HIT.kopi) return busy ? { title: busy === BUSY.way ? 'On the way to the kitchen' : 'Making a coffee', keys: [['Stop', stop]] } : { title: 'Kitchen', keys: [['Make a coffee', go()]] };
    if (hit === HIT.table) return busy === BUSY.at ? { title: 'At the meeting table', about: 'The red chair is yours.', keys: [meeting, ['Get up', stop]] } : busy ? { title: 'On the way to the meeting table', keys: [['Stop', stop]] } : { title: 'Meeting table', keys: [['Sit down', go()], meeting] };
    if (hit < DESKS) {
      const p = this.at(hit), papers = p ? deskPapers(app, p.id).length : 0;
      if (!p) return null;
      return { title: p.name, about: p.role, pic: () => app.face(p), keys: [
        app.open !== p.id && [`Talk to ${p.name}`, () => this.talkTo(p)], ['Wave', go(1)], mug && ['Give your coffee', () => { go(2)(); app.note(`${p.name} is happy with your coffee.`); }],
        papers > 0 && [papers === 1 ? 'Look at the file' : `Look at ${papers} files`, () => deskDialog(app, p.id)]].filter(Boolean) };
    }
    if (hit >= HIT.freeDesk && hit < HIT.freeDesk + DESKS) return { title: 'Free desk', keys: [['Add a co-worker', () => app.hire(hit - HIT.freeDesk)]] };
    return {
      [HIT.board]: { title: 'Notice board', about: 'The handbook is on the shelf below it.', keys: [['Read the notices', () => boardDialog(app)], ['Open the handbook', () => handbookDialog(app)]] },
      [HIT.page]: { title: 'Calendar', keys: [['Open the calendar', () => calendarDialog(app)]] },
      [HIT.cabinet]: { title: 'Filing cabinet', keys: [['Open it', () => cabinetDialog(app)]] },
      [HIT.plan]: { title: 'Kanban board', keys: [['Open the board', () => planDialog(app, 'board')]] },
      [HIT.wall]: { title: 'Wall of screens', keys: [['See all screens', () => screensDialog(app)], ['Open the kanban board', () => planDialog(app, 'board')]] },
    }[hit] ?? null;
  }

  paint(card) {
    const had = this.here.contains(document.activeElement);
    this.here.hidden = !card;
    this.here.replaceChildren(...(!card ? [] : [
      card.pic?.(),
      el('div', { class: 'who' }, el('b', {}, card.title), card.about && el('i', {}, card.about)),
      el('div', { class: 'keys' }, card.keys.map(([text, act], i) => el('button', { type: 'button', on: { click: act } }, text, !i && !touch.matches && el('kbd', {}, 'Space')))),
    ].filter(Boolean)));
    // Whoever goes from button to button does not have to start over.
    if (had) this.here.querySelector('button')?.focus({ preventScroll: true });
    this.hint.textContent = this.moved ? '' : touch.matches ? 'Tap the floor to walk there. Drag to look around.' : 'Walk with the arrow keys or click the floor. Drag to look around.';
  }

  // The window in which you choose how you look.
  dress() {
    const { app } = this, looks = { ...(this.looks ?? randomLooks()) }, picture = el('div', { class: 'picture', 'aria-hidden': 'true' }), editor = looksEditor(looks, { desk: false });
    app.dialog((shut) => el('form', { class: 'sheet person', on: { submit: (e) => { e.preventDefault(); app.decor.change({ me: looks }); this.apply(); shut(); } } },
      el('aside', {}, picture, el('button', { type: 'button', on: { click: () => { Object.assign(looks, randomLooks()); editor.fill(); } } }, 'Surprise me')),
      el('div', { class: 'fields' }, el('h2', {}, 'How you look'), editor.part,
        el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'submit', class: 'main' }, 'Save')))), { wide: true });
    app.preview = (renderer, t) => renderer.live(picture, looks, 0xb7d3c4, { t, turn: Math.sin(t * 0.5) * 0.45, tall: 1.55 });
  }
}
