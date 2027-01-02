// How the office looks: its style, the things in it and the pets. The page changes it at once, and
// the server keeps it. Outside the Decorate panel, a click on a thing does what the thing is for,
// and a click on a pet goes down to it.
import { el, icon } from './kit.js';
import { LOOKS, lookOf, THINGS, thingOf, MOST_THINGS, NO_ROOM, PETS, petOf, MOST_PETS, ASK, USED, DECOR, HIT } from './world.js';
import * as sound from './sound.js';

const PET = 100;   // pets come after the things in `still`
const BACKDROP = 0xdce9e2, SMALL = 176;
const a = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}`;
const the = (kind) => `the ${THINGS[thingOf(kind)].name.toLowerCase()}`;
const freeId = (list) => Math.max(0, ...list.map((x) => x.id)) + 1;

// What it says when someone goes to a thing. `who` is a name.
const GOES = {
  monstera: (who) => `${who} is going to water it.`, palm: (who) => `${who} is going to water it.`, snakeplant: (who) => `${who} is going to water it.`,
  chair: (who) => `${who} is taking a break in the lounge chair.`, sofa: (who) => `${who} is taking a break on the sofa.`, beanbag: (who) => `${who} is taking a break on the beanbag.`,
  bookshelf: (who) => `${who} is off to find a book.`, coffee: (who) => `${who} is making you a coffee.`, arcade: (who) => `${who} is off to beat the high score.`,
  tennis: (who, other) => `${who} plays against ${other}.`,
  feedingmat: (who) => `${who} is going to fill the bowls.`, toybasket: (who) => `${who} is going to throw the ball.`,
};
const HAPPENS = {
  aquarium: 'The fish have been fed.', gong: 'Everyone who is free stops to cheer.', petbed: 'Time for a nap.', feedingmat: 'The bowls are full.', cattree: 'The best view in the office.',
  tunnel: 'In at one end, out at the other.', pool: 'Time for a splash.', toybasket: 'Nobody is free, so you threw the ball yourself.', grass: 'Lunch is served.',
};
// Who uses it, for when there is no such pet.
const FOR = {
  petbed: 'a cat, a rabbit, a tortoise or a hedgehog', cattree: 'a cat or a parrot', tunnel: 'a cat, a dog, a rabbit or a hedgehog', pool: 'a duck or a dog',
  toybasket: 'any pet but a tortoise', grass: 'a rabbit, a tortoise, a duck or a hedgehog',
};

export class Decor {
  // `view` has the 3D world, the drawing of the page and the one for small pictures.
  constructor(app, view) {
    this.app = app;
    this.view = view;
    this.playing = new Set();   // jukeboxes that are on
    this.pictures = new Map();  // what is on a small picture -> canvas
    this.wanted = new Map();    // the small pictures that are still to be drawn
    this.open = false;
    this.tab = 'look';
    this.chosen = null;         // the thing with the buttons over it
    this.drag = null;
    this.pet = null;            // the pet you are with
    this.fresh = { kind: 'cat', coat: 0, name: '' };
    this.root = document.getElementById('decor');
    this.tools = el('div', { id: 'tools', hidden: true, role: 'toolbar' });
    this.card = el('section', { id: 'pet', hidden: true, 'aria-label': 'Pet' });
    document.body.append(this.tools, this.card);
  }

  get now() { const d = this.app.state?.decor; return d?.set ? d : DECOR; }
  thing(id) { return this.now.things.find((t) => t.id === id); }
  petBy(id) { return this.now.pets.find((p) => p.id === id); }

  // Shows the office as the state says.
  apply() {
    const { world, renderer } = this.view, d = this.now;
    if (!world) return;
    if (world.look(lookOf(d.look))) {
      // The walls and the furniture have other shapes now.
      renderer.fetch();
      this.view.studio?.fetch();
    }
    world.furnish(d.things.map((t) => ({ ...t, on: t.on || this.playing.has(t.id) })));
    // No music without its jukebox: it may be gone, or put away because the desks stand another way.
    for (const id of this.playing) if (this.thing(id)?.kind !== 'jukebox' || world.thing(id).away) this.playing.delete(id);
    sound.music(this.playing.size > 0);
    world.pets(d.pets);
    if (this.chosen && !this.thing(this.chosen)) this.choose(null);
    if (this.pet && !this.petBy(this.pet)) this.leave();
    this.app.walk?.apply();
    if (this.open) this.paint();
  }

  // Changes it here, and then on the server. One call at a time, and always with the newest.
  change(next, undo = '') {
    const was = this.now;
    this.app.state.decor = { ...was, ...next, set: true };
    this.last = undo ? { text: undo, things: was.things, pets: was.pets } : null;
    this.apply();
    this.unsaved = true;
    this.save();
  }
  async save() {
    if (this.saving) return;
    this.saving = true;
    while (this.unsaved) {
      this.unsaved = false;
      try { await this.app.call('decor', this.app.state.decor); }
      catch { this.unsaved = false; this.saving = false; this.app.reload(); return; }
    }
    this.saving = false;
  }
  // Someone changed it on another page.
  hear(d) {
    if (this.saving || this.unsaved) return;
    this.app.state.decor = d;
    this.apply();
  }

  repaint(id) {
    if (!this.view.world) return this.missing();
    const l = LOOKS[lookOf(id)];
    this.change({ look: l.id });
    this.app.note(`The office is now ${l.name}.`);
  }
  missing() { this.app.note('This browser cannot draw the 3D office, so there is nothing to decorate.', true); }

  // Things that do something

  use(id) {
    const { world } = this.view, t = this.thing(id), kind = THINGS[thingOf(t?.kind)];
    if (!kind?.use) return;
    const { said, who } = world.use(id), names = who.map((d) => this.app.state.team.find((p) => p.desk === d)?.name).filter(Boolean);
    if (names.length) this.app.note(GOES[t.kind](...names));
    else if (t.kind === 'lamp') this.change({ things: this.now.things.map((x) => (x.id === id ? { ...x, on: said === USED.on } : x)) });
    else if (t.kind === 'jukebox') {
      if (said === USED.on) this.playing.add(id); else this.playing.delete(id);
      sound.music(this.playing.size > 0);
    } else if (said === USED.on) {
      if (t.kind === 'gong') sound.gong();
      this.app.note(HAPPENS[t.kind] ?? kind.name);
    } else if (said !== USED.not) this.app.note(this.refusal(t, said));
    if (this.chosen === id) this.toolbar();
  }
  // Why nothing came of it.
  refusal(t, said) {
    if (said === USED.noPet) return this.now.pets.length ? `None of your pets uses it. It is for ${FOR[t.kind] ?? 'other pets'}.` : 'There is no pet yet. Add one under Decorate, Pets.';
    if (said === USED.already) return THINGS[thingOf(t.kind)].pet ? 'The pets that use it are busy right now. Try again in a moment.' : `Someone is at ${the(t.kind)} already.`;
    if (said === USED.needsTwo) return 'It takes two to play, and only one person is free right now.';
    return 'Nobody is free right now. Try again when someone has finished.';
  }

  music(on) {
    const box = this.now.things.find((t) => t.kind === 'jukebox' && !this.view.world?.thing(t.id)?.away);
    if (!box) { this.app.note('There is no jukebox yet. Add one under Decorate, Things.'); return; }
    if (this.playing.size > 0 !== on) this.use(this.playing.values().next().value ?? box.id);
  }

  // What the pointer is on: the words beside it, or nothing where a click does nothing.
  hint(hit) {
    if (this.drag?.moved) return NO_ROOM[this.drag.why];
    if (hit >= HIT.pet) { const p = this.now.pets[hit - HIT.pet]; return this.open || !p ? '' : `Play with ${p.name}`; }
    const t = this.now.things[hit - HIT.thing], kind = THINGS[thingOf(t?.kind)];
    if (!kind) return '';
    if (this.open) return `Move ${the(t.kind)}`;
    return kind.use ? `${kind.name}: ${(kind.on && (t.on || this.playing.has(t.id)) ? kind.on : kind.use).toLowerCase()}` : '';
  }
  press(hit) {
    if (hit >= HIT.pet) { const p = this.now.pets[hit - HIT.pet]; if (p) this.meet(p.id); return; }
    const t = this.now.things[hit - HIT.thing];
    if (t) this.use(t.id);
  }

  // Dragging. `at` is where the pointer is, from -1 to 1. Says whether it took hold of something.
  grab(hit, at) {
    const t = this.open && hit >= HIT.thing && hit < HIT.pet && this.now.things[hit - HIT.thing];
    this.drag = t ? { id: t.id, from: at, moved: false } : null;
    return !!t;
  }
  carry(at) {
    const d = this.drag, { world } = this.view;
    if (!d.moved) { d.moved = true; this.choose(d.id); world.hold(d.id); world.carry(...d.from); this.tools.hidden = true; }
    d.why = world.carry(...at);
  }
  release() {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (!d.moved) this.choose(d.id); else this.put(d.id, this.view.world.drop());
  }
  // Keeps where a thing stands now, or says why it cannot stand there.
  put(id, why) {
    if (why) { this.app.note(NO_ROOM[why], true); this.toolbar(); return; }
    const at = this.view.world.thing(id);
    this.change({ things: this.now.things.map((t) => (t.id === id ? { ...t, x: at.x, z: at.z, turn: at.turn } : t)) });
    this.toolbar();
  }

  choose(id) {
    this.chosen = id;
    this.view.world.ring(id);
    this.toolbar();
    for (const li of this.root.querySelectorAll('.owned [data-id]')) li.classList.toggle('on', Number(li.dataset.id) === id);
  }
  toolbar() {
    const t = this.open && this.thing(this.chosen), kind = THINGS[thingOf(t?.kind)];
    if (!t || this.view.world.thing(t.id)?.away) { this.tools.hidden = true; return; }
    this.tools.setAttribute('aria-label', kind.name);
    this.tools.hidden = false;
    this.tools.replaceChildren(...[
      el('button', { type: 'button', on: { click: () => { if (this.view.world.turnThing(t.id)) this.put(t.id, 0); else this.app.note('It cannot turn here. Something is in the way.', true); } } }, icon('turn'), 'Turn'),
      kind.use && el('button', { type: 'button', on: { click: () => this.use(t.id) } }, kind.on && (t.on || this.playing.has(t.id)) ? kind.on : kind.use),
      el('button', { type: 'button', class: 'away', on: { click: () => this.remove(t.id) } }, icon('bin'), 'Remove'),
    ].filter(Boolean));
  }
  // Keeps the buttons over their thing while the camera moves.
  place() {
    if (this.tools.hidden) return;
    const t = this.view.world.thing(this.chosen);
    if (!t) return;
    const box = this.tools.getBoundingClientRect(), panel = this.root.getBoundingClientRect(), phone = panel.left < 10;
    const right = phone ? innerWidth : panel.left, bottom = phone ? panel.top : innerHeight;
    const x = Math.min(right - box.width - 8, Math.max(8, (t.px * 0.5 + 0.5) * innerWidth - box.width / 2));
    const y = Math.min(bottom - box.height - 8, Math.max(8, (0.5 - t.py * 0.5) * innerHeight - box.height - 10));
    this.tools.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  // The arrow keys move the chosen thing by a hand's width.
  key(e) {
    const by = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] }[e.key];
    if (!by || !this.open || !this.chosen || e.target.closest('input, [role=tablist]')) return false;
    e.preventDefault();
    this.put(this.chosen, this.view.world.shift(this.chosen, ...by));
    return true;
  }

  add(kind) {
    const { world } = this.view, name = THINGS[thingOf(kind)].name;
    if (this.now.things.length >= MOST_THINGS) { this.app.note(`There is room for ${MOST_THINGS} things. Remove something first.`, true); return; }
    const at = world.roomFor(kind);
    if (!at) { this.app.note(`There is no room left for ${a(name)}. Move or remove something first.`, true); return; }
    const id = freeId(this.now.things);
    this.change({ things: [...this.now.things, { id, kind, x: at.x, z: at.z, turn: at.turn, on: false }] });
    this.choose(id);
    // On a phone the whole office is small, so go and look.
    if (innerWidth <= 820) this.near(id);
  }
  near(id) { this.view.world.near(id); this.app.lost(); }
  remove(id) {
    const t = this.thing(id);
    this.change({ things: this.now.things.filter((x) => x.id !== id) }, `You removed ${the(t.kind)}.`);
  }

  // The panel

  show(tab) {
    if (!this.view.world) return this.missing();
    this.leave();
    this.app.walk?.stop();
    if (this.app.open) this.app.chat.close();
    if (tab) this.tab = tab;
    this.open = true;
    this.root.hidden = false;
    document.body.classList.add('decorating');
    this.paint(true);
    this.app.moved();
    this.root.querySelector('h2').focus({ preventScroll: true });
  }
  close() {
    if (!this.open) return false;
    this.choose(null);
    this.open = false;
    this.last = null;
    this.root.hidden = true;
    document.body.classList.remove('decorating');
    this.app.moved();
    return true;
  }

  paint(whole = false) {
    const tabs = [['look', 'Look'], ['things', 'Things'], ['pets', 'Pets']];
    if (whole) {
      this.list = el('div', { class: 'goods', role: 'tabpanel' });
      const go = (id) => { this.tab = id; this.last = null; this.choose(null); this.paint(true); this.root.querySelector('[aria-selected=true]').focus(); };
      this.root.replaceChildren(
        el('header', {}, el('div', { class: 'who' }, el('h2', { tabIndex: -1 }, 'Decorate'), el('p', {}, 'Every change is saved.')), el('button', { type: 'button', class: 'done', on: { click: () => this.close() } }, 'Done')),
        el('div', { class: 'tabs', role: 'tablist', on: { keydown: (e) => {
          const n = tabs.findIndex(([id]) => id === this.tab), to = { ArrowRight: n + 1, ArrowLeft: n + 2 }[e.key];
          if (to !== undefined) { e.preventDefault(); go(tabs[to % 3][0]); }
        } } }, tabs.map(([id, name]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === this.tab), tabIndex: id === this.tab ? 0 : -1, on: { click: () => go(id) } }, name))),
        this.list);
    }
    // Typing goes on in the same field, and the list stays where it was.
    const had = this.root.contains(document.activeElement) && document.activeElement.dataset.key, down = whole ? 0 : this.list.scrollTop;
    this.list.replaceChildren(this.undo(), ...{ look: () => this.looks(), things: () => this.things(), pets: () => this.pets() }[this.tab]());
    this.list.scrollTop = down;
    if (had) this.list.querySelector(`[data-key="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
  }

  undo() {
    if (!this.last) return '';
    const { text, things, pets } = this.last;
    return el('p', { class: 'undo', role: 'status' }, el('span', {}, text), el('button', { type: 'button', class: 'link', on: { click: () => this.change({ things, pets }) } }, 'Undo'));
  }

  looks() {
    return [
      el('div', { class: 'styles', role: 'radiogroup', 'aria-label': 'The look of the office' }, LOOKS.map((l) => el('label', {},
        el('input', { type: 'radio', name: 'look', checked: l.id === this.now.look, data: { key: l.id }, on: { change: () => this.change({ look: l.id }) } }),
        el('img', { src: `looks/${l.id}.jpg`, alt: '', width: 480, height: 300 }), el('b', {}, l.name), el('i', {}, l.about)))),
      el('p', { class: 'soft' }, 'The desks can stand another way too. ', el('button', { type: 'button', class: 'link', on: { click: () => this.app.settings() } }, 'Choose that in Settings')),
    ];
  }

  shop(kinds) {
    return el('div', { class: 'shop' }, kinds.map((t) => el('button', { type: 'button', 'aria-label': `Add ${a(t.name)}`, data: { key: `add-${t.id}` }, on: { click: () => this.add(t.id) } },
      this.picture(thingOf(t.id)), el('b', {}, t.name), t.use && el('i', {}, t.use))));
  }
  things() {
    const { world } = this.view, own = this.now.things;
    return [
      el('p', { class: 'soft' }, matchMedia('(pointer: coarse)').matches ? 'Tap something to add it. Then drag it where you want it.' : 'Click something to add it. Then drag it where you want it, or use the arrow keys.'),
      this.shop(THINGS.filter((t) => !t.pet)),
      el('h3', {}, 'For the pets'),
      this.shop(THINGS.filter((t) => t.pet)),
      el('h3', {}, `In your office (${own.length})`),
      own.length ? el('ul', { class: 'owned' }, own.map((t) => {
        const kind = THINGS[thingOf(t.kind)], away = world.thing(t.id)?.away;
        return el('li', { class: this.chosen === t.id ? 'on' : '', data: { id: t.id } },
          el('button', { type: 'button', class: 'whole', disabled: away, data: { key: `own-${t.id}` }, on: { click: () => { this.choose(t.id); this.near(t.id); } } }, this.picture(thingOf(t.kind)), el('span', {}, el('b', {}, kind.name), away && el('i', {}, 'No room with the desks like this'))),
          el('button', { type: 'button', class: 'bin', 'aria-label': `Remove ${the(t.kind)}`, title: 'Remove', on: { click: () => this.remove(t.id) } }, icon('bin')));
      })) : el('p', { class: 'soft' }, 'Nothing yet.'),
    ];
  }

  pets() {
    const own = this.now.pets, f = this.fresh, kind = PETS[petOf(f.kind)];
    const idea = kind.called.find((n) => !own.some((p) => p.name === n)) ?? kind.called[0];
    const full = own.length >= MOST_PETS;
    const name = el('input', { type: 'text', value: f.name, placeholder: idea, maxLength: 20, autocomplete: 'off', data: { key: 'name' }, on: { input: () => { f.name = name.value; } } });
    return [
      own.length > 0 && el('ul', { class: 'owned' }, own.map((p) => el('li', { data: { pet: p.id } },
        el('button', { type: 'button', class: 'whole', data: { key: `pet-${p.id}` }, on: { click: () => this.meet(p.id) } }, this.picture(PET + petOf(p.kind), p.coat), el('span', {}, el('b', {}, p.name), el('i', {}, 'Play'))),
        el('button', { type: 'button', class: 'bin said', 'aria-label': `Remove ${p.name}`, on: { click: () => this.letGo(p.id) } }, icon('bin'), 'Remove')))),
      el('h3', {}, 'Add a pet'),
      full ? el('p', { class: 'soft' }, `The office has room for ${MOST_PETS} pets.`) : el('form', { class: 'newpet', on: { submit: (e) => {
        e.preventDefault();
        const pet = { id: freeId(own), kind: f.kind, coat: f.coat, name: f.name.trim() || idea };
        f.name = '';
        this.change({ pets: [...own, pet] });
        this.app.note(`${pet.name} has moved in.`);
      } } },
        el('div', { class: 'shop', role: 'radiogroup', 'aria-label': 'Kind' }, PETS.map((k, n) => el('label', {},
          el('input', { type: 'radio', name: 'kind', checked: k.id === f.kind, data: { key: `kind-${k.id}` }, on: { change: () => { f.kind = k.id; f.coat = 0; this.paint(); } } }),
          this.picture(PET + n, k.id === f.kind ? f.coat : 0), el('b', {}, k.name)))),
        el('div', { class: 'coats', role: 'radiogroup', 'aria-label': 'Colour' }, kind.coats.map((c, n) => el('label', { title: c },
          el('input', { type: 'radio', name: 'coat', 'aria-label': c, checked: n === f.coat, data: { key: `coat-${n}` }, on: { change: () => { f.coat = n; this.paint(); } } }), el('span', { style: `background:${kind.inks[n]}` })))),
        el('label', { class: 'field' }, el('span', {}, 'Name'), name),
        el('button', { type: 'submit', class: 'main' }, `Add the ${kind.name.toLowerCase()}`)),
      el('h3', {}, 'Things for them'),
      el('p', { class: 'soft' }, 'They use these by themselves. Your team does too, when someone has nothing to do.'),
      this.shop(THINGS.filter((t) => t.pet)),
    ].filter(Boolean);
  }
  // It walks out of the door, and comes back if you change your mind.
  letGo(id) {
    const p = this.petBy(id), at = this.now.pets.indexOf(p);
    if (!p) return;
    this.change({ pets: this.now.pets.filter((x) => x.id !== id) });
    this.app.note(`${p.name} is moving out.`, false, ['Undo', () => {
      const now = this.now.pets;
      if (this.petBy(id) || now.length >= MOST_PETS) return;
      this.change({ pets: [...now.slice(0, at), p, ...now.slice(at)] });
      this.app.note(`${p.name} stays.`);
    }]);
  }

  // A small picture from the 3D office itself. They come one by one, so that the page stays quick.
  // For the window with all the names.
  callThem(names) { this.change({ pets: this.now.pets.map((x) => (names.has(x.id) ? { ...x, name: names.get(x.id) } : x)) }); }
  pets_here() { return this.now.pets.map((pet) => ({ pet, kind: PETS[petOf(pet.kind)].name, pic: this.picture(PET + petOf(pet.kind), pet.coat) })); }
  picture(what, coat = 0) {
    const look = lookOf(this.now.look), key = `${look}-${what}-${coat}`, c = el('canvas', { width: SMALL, height: SMALL, 'aria-hidden': 'true' });
    const master = this.pictures.get(key), job = this.wanted.get(key);
    if (master) c.getContext('2d').drawImage(master, 0, 0);
    else if (job) job.on.push(c);
    else this.wanted.set(key, { what, coat, look, on: [c] });
    return c;
  }
  // Draws one of them. Another look may have come since, and then it is not needed any more.
  tick() {
    const [key, job] = this.wanted.entries().next().value ?? [];
    if (!key) return;
    this.wanted.delete(key);
    if (job.look !== lookOf(this.now.look) || !this.view.studio) return;
    const master = el('canvas', { width: SMALL, height: SMALL });
    this.view.studio.still(master, job.what, { coat: job.coat, look: job.look, backdrop: BACKDROP, t: 1 });
    this.pictures.set(key, master);
    for (const c of job.on) c.getContext('2d').drawImage(master, 0, 0);
  }

  // Being with a pet

  meet(id) {
    const { world } = this.view, p = this.petBy(id);
    if (!p) return;
    if (this.pet === id) { this.ask(ASK.stroke); return; }
    this.close();
    if (this.app.open) this.app.chat.close();
    this.pet = id;
    document.body.classList.add('petting');
    this.card.hidden = false;
    this.greet();
    this.app.moved();
    world.withPet(id);
    this.card.querySelector('h2').focus({ preventScroll: true });
  }
  greet() {
    const p = this.petBy(this.pet), kind = PETS[petOf(p.kind)];
    const rename = () => {
      const field = el('input', { type: 'text', value: p.name, maxLength: 20, 'aria-label': 'Name', autocomplete: 'off' });
      const form = el('form', { on: { submit: (e) => {
        e.preventDefault();
        const name = field.value.trim();
        if (name && name !== p.name) this.change({ pets: this.now.pets.map((x) => (x.id === p.id ? { ...x, name } : x)) });
        this.greet();
      } } }, field, el('button', { type: 'submit' }, 'Save'));
      this.card.querySelector('.top > div').replaceChildren(form);
      field.select();
    };
    this.card.replaceChildren(
      el('div', { class: 'top' }, this.picture(PET + petOf(p.kind), p.coat),
        el('div', {}, el('h2', { tabIndex: -1 }, p.name), el('button', { type: 'button', class: 'link', on: { click: rename } }, 'Change the name')),
        el('button', { type: 'button', class: 'round', 'aria-label': 'Back to the office', on: { click: () => this.leave() } }, icon('close'))),
      el('div', { class: 'keys' }, [[ASK.stroke, 'Stroke'], [ASK.treat, 'Give a treat'], [ASK.ball, 'Throw a ball'], [ASK.trick, kind.trick]].map(([what, text]) => el('button', { type: 'button', on: { click: () => this.ask(what) } }, text))),
      el('div', { class: 'more' },
        el('button', { type: 'button', class: 'company', on: { click: () => this.company() } }, icon('people'), 'Ask someone to play'),
        el('button', { type: 'button', class: 'away', 'aria-label': `Remove ${p.name}`, on: { click: () => this.letGo(p.id) } }, icon('bin'), 'Remove')));
  }
  // Somebody with nothing to do comes to play.
  company() {
    const p = this.petBy(this.pet), { said, who } = this.view.world.mindPet(p.id), name = this.app.state.team.find((x) => x.desk === who[0])?.name;
    this.app.note(name ? `${name} is coming to play with ${p.name}.` : said === USED.already ? `${p.name} has company already.` : 'Nobody is free right now. Try again when someone has finished.');
  }
  // You said it aloud.
  heard(id, what) {
    if (!this.view.world) return this.missing();
    if (this.app.walk?.on && what !== 'company') { this.app.walk.heard(id, what); return; }
    this.app.walk?.stop();
    if (this.pet !== id) this.meet(id);
    if (what === 'company') this.company(); else if (ASK[what]) this.ask(ASK[what]);
  }
  asks(id, what) { return this.view.world.askPet(id, ASK[what]); }
  ask(what) { if (!this.view.world.askPet(this.pet, what)) this.app.note(`${this.petBy(this.pet).name} is still busy. Give it a moment.`); }
  leave() {
    if (!this.pet) return false;
    this.pet = null;
    this.card.hidden = true;
    document.body.classList.remove('petting');
    this.view.world.withPet(null);
    this.app.moved();
    return true;
  }
}
